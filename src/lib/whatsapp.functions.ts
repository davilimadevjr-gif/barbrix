import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type Ctx = { supabase: import("@supabase/supabase-js").SupabaseClient; userId: string };
async function minhaBarbearia(ctx: Ctx) {
  const { data } = await ctx.supabase.from("barbearias").select("id").eq("owner_id", ctx.userId).order("created_at").limit(1).maybeSingle();
  return (data as { id: string } | null)?.id ?? null;
}

/** Salva a conexão depois de validar o token na Meta. O token é cifrado e nunca volta ao navegador. */
export const salvarConexaoWA = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({
    phone_number_id: z.string().regex(/^\d{5,25}$/),
    waba_id: z.string().regex(/^\d{5,25}$/),
    token: z.string().min(20).max(1000).optional(),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const b = await minhaBarbearia(context as Ctx);
    if (!b) return { ok: false, erro: "Estabelecimento não encontrado." };
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { chamarGraph, cifrar, decifrar } = await import("./whatsapp.server");
    const { data: atual } = await db.from("whatsapp_config").select("token_cifrado").eq("barbearia_id", b).maybeSingle();
    const token = data.token ?? (atual ? await decifrar(atual.token_cifrado) : null);
    if (!token) return { ok: false, erro: "Informe o token permanente." };
    const r = await chamarGraph(token, `${data.phone_number_id}?fields=display_phone_number,verified_name`);
    if (!r.ok) return { ok: false, erro: `A Meta recusou: ${((r.corpo["error"] as { message?: string }) ?? {}).message ?? r.status}` };
    const { data: outro } = await db.from("whatsapp_config").select("barbearia_id").eq("phone_number_id", data.phone_number_id).neq("barbearia_id", b).maybeSingle();
    if (outro) return { ok: false, erro: "Este número já está conectado a outro estabelecimento." };
    const { error } = await db.from("whatsapp_config").upsert({
      barbearia_id: b, phone_number_id: data.phone_number_id, waba_id: data.waba_id, token_cifrado: await cifrar(token),
      numero_exibicao: String(r.corpo["display_phone_number"] ?? ""), verificado_em: new Date().toISOString(), ultimo_erro: null, updated_at: new Date().toISOString(),
    }, { onConflict: "barbearia_id" });
    if (error) return { ok: false, erro: "Não foi possível salvar." };
    // cria os 3 modelos na WABA desta barbearia (ou só lê o status, se já existirem)
    const { sincronizarModelos } = await import("./whatsapp.server");
    const m = await sincronizarModelos(b, { criar: true }).catch(() => null);
    return { ok: true, numero: String(r.corpo["display_phone_number"] ?? ""), semPermissaoModelos: !!m?.semPermissao };
  });

export const testarConexaoWA = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const b = await minhaBarbearia(context as Ctx);
    if (!b) return { ok: false, erro: "Estabelecimento não encontrado." };
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { chamarGraph, decifrar } = await import("./whatsapp.server");
    const { data: cfg } = await db.from("whatsapp_config").select("*").eq("barbearia_id", b).maybeSingle();
    if (!cfg) return { ok: false, erro: "WhatsApp não conectado." };
    const r = await chamarGraph(await decifrar(cfg.token_cifrado), `${cfg.phone_number_id}?fields=display_phone_number,quality_rating`);
    const erro = r.ok ? null : (((r.corpo["error"] as { message?: string }) ?? {}).message ?? `Erro ${r.status}`);
    await db.from("whatsapp_config").update(r.ok ? { verificado_em: new Date().toISOString(), ultimo_erro: null } : { ultimo_erro: erro }).eq("barbearia_id", b);
    if (r.ok) {
      // Checagem de forma de pagamento na conta WhatsApp Business (se a Meta não informar, não alerta).
      const { AVISO_PAGAMENTO } = await import("./whatsapp.server");
      const w = await chamarGraph(await decifrar(cfg.token_cifrado), `${cfg.waba_id}?fields=primary_funding_id`);
      if (w.ok) await db.from("whatsapp_config").update(w.corpo["primary_funding_id"]
        ? { alerta_pagamento: null, alerta_pagamento_em: null }
        : { alerta_pagamento: AVISO_PAGAMENTO, alerta_pagamento_em: new Date().toISOString() }).eq("barbearia_id", b);
    }
    return r.ok ? { ok: true, numero: String(r.corpo["display_phone_number"] ?? ""), qualidade: String(r.corpo["quality_rating"] ?? "") } : { ok: false, erro };
  });

export const desconectarWA = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const b = await minhaBarbearia(context as Ctx);
    if (!b) return { ok: false };
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    await db.from("whatsapp_config").delete().eq("barbearia_id", b);
    return { ok: true };
  });

/** Resposta da equipe pela caixa Conversas. Fora da janela de 24 h só vai template. */
export const responderConversa = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ conversa_id: z.string().uuid(), texto: z.string().trim().max(4000).optional(), retomada: z.boolean().optional() }).parse(i))
  .handler(async ({ data, context }) => {
    // RLS: só enxerga conversas da própria barbearia
    const { data: c } = await (context as Ctx).supabase.from("conversas").select("id, barbearia_id, telefone, wa_id, canal, ultima_msg_cliente_em").eq("id", data.conversa_id).maybeSingle();
    const conv = c as { id: string; barbearia_id: string; telefone: string; wa_id: string | null; canal: string; ultima_msg_cliente_em: string | null } | null;
    if (!conv || conv.canal !== "whatsapp") return { ok: false, erro: "Conversa não encontrada." };
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { enviarEGravar, enviarWA } = await import("./whatsapp.server");
    const dentro = !!conv.ultima_msg_cliente_em && Date.now() - new Date(conv.ultima_msg_cliente_em).getTime() < 24 * 3600_000;
    await db.from("conversas").update({ status: "humano", handoff_visto: true }).eq("id", conv.id);
    if (data.retomada) {
      const { modeloAprovado } = await import("./whatsapp.server");
      if (!(await modeloAprovado(db, conv.barbearia_id, "barbrix_retomada")))
        return { ok: false, erro: "O modelo de retomada ainda não foi aprovado pela Meta. Veja o status em Atendente IA." };
      const { data: cfg } = await db.from("whatsapp_config").select("template_retomada, idioma_template").eq("barbearia_id", conv.barbearia_id).single();
      const r = await enviarWA(conv.barbearia_id, conv.wa_id || conv.telefone, { type: "template", template: { name: cfg!.template_retomada, language: { code: cfg!.idioma_template } } });
      await db.from("mensagens").insert({ conversa_id: conv.id, barbearia_id: conv.barbearia_id, papel: "humano", conteudo: "[Modelo de retomada enviado]",
        wa_saida_id: r.ok ? (r.id ?? null) : null, status_entrega: r.ok ? "aceita" : "falhou", erro_envio: r.ok ? null : r.erro });
      return r.ok ? { ok: true } : { ok: false, erro: r.erro };
    }
    if (!dentro) return { ok: false, codigo: "janela", erro: "Passaram 24 h desde a última mensagem do cliente. Envie o modelo de retomada." };
    if (!data.texto) return { ok: false, erro: "Escreva a mensagem." };
    const r = await enviarEGravar(conv.barbearia_id, conv.id, conv.telefone, data.texto, "humano");
    return r.ok ? { ok: true } : { ok: false, erro: r.erro };
  });

/** Atualiza o status dos modelos; com `nome`, reenvia aquele modelo à Meta. */
export const modelosWA = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ reenviar: z.enum(["barbrix_lembrete", "barbrix_lembrete_aviso", "barbrix_retomada", "barbrix_mensagem", "operah_fid_aniversario", "operah_fid_pontos", "operah_fid_faltam"]).optional() }).parse(i))
  .handler(async ({ data, context }) => {
    const b = await minhaBarbearia(context as Ctx);
    if (!b) return { ok: false, erro: "Estabelecimento não encontrado." };
    const { sincronizarModelos } = await import("./whatsapp.server");
    if (data.reenviar) {
      const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
      // força reenvio: zera a versão salva desse modelo
      await db.from("whatsapp_modelos").update({ versao: 0 }).eq("barbearia_id", b).eq("nome", data.reenviar);
      return sincronizarModelos(b, { criar: true, somente: data.reenviar });
    }
    return sincronizarModelos(b);
  });
