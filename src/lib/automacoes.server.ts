// Motor das automações. Não conhece provedor: usa um Canal (hoje WhatsApp).
import { montarTexto, type TipoAutomacao } from "./automacoes";

export interface Canal {
  nome: string;
  /** Envia uma mensagem iniciada pela barbearia. */
  enviar(barbeariaId: string, telefone: string, p: { nome: string; barbearia: string; texto: string }): Promise<{ ok: boolean; id?: string | undefined; erro?: string | undefined }>;
  /** O canal está pronto para essa barbearia? (ex.: modelo aprovado) */
  pronto(barbeariaId: string): Promise<boolean>;
}

export const canalWhatsApp: Canal = {
  nome: "whatsapp",
  async pronto(barbeariaId) {
    const wa = await import("./whatsapp.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin.from("whatsapp_config").select("ativo").eq("barbearia_id", barbeariaId).maybeSingle();
    return !!data?.ativo && (await wa.modeloAprovado(supabaseAdmin as never, barbeariaId, "barbrix_mensagem"));
  },
  async enviar(barbeariaId, telefone, p) {
    const { enviarWA } = await import("./whatsapp.server");
    return enviarWA(barbeariaId, telefone, {
      type: "template",
      template: { name: "barbrix_mensagem", language: { code: "pt_BR" },
        components: [{ type: "body", parameters: [p.nome.split(" ")[0] || p.nome, p.barbearia, p.texto].map((text) => ({ type: "text", text })) }] },
    });
  },
};

export async function processarAutomacoes(canal: Canal = canalWhatsApp, limite = 100) {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { data: cands, error } = await db.rpc("automacoes_candidatos", { _limite: limite });
  if (error) throw new Error(error.message);
  const prontos = new Map<string, boolean>();
  let enviados = 0;
  for (const c of cands ?? []) {
    if (!prontos.has(c.barbearia_id)) prontos.set(c.barbearia_id, await canal.pronto(c.barbearia_id).catch(() => false));
    if (!prontos.get(c.barbearia_id)) continue;
    const texto = montarTexto(c.texto, { nome: c.nome, dias: c.dias, barbeiro: c.barbeiro });
    if (!texto) continue;
    // reserva antes de enviar (índice único evita pós-atendimento duplicado)
    const { data: res, error: e1 } = await db.from("automacao_envios").insert({
      barbearia_id: c.barbearia_id, cliente_id: c.cliente_id, agendamento_id: c.agendamento_id,
      tipo: c.tipo as TipoAutomacao, canal: canal.nome, telefone: c.telefone, texto, status: "enviando",
    }).select("id").single();
    if (e1 || !res) continue;
    const r = await canal.enviar(c.barbearia_id, c.telefone, { nome: c.nome, barbearia: c.barbearia, texto })
      .catch((e) => ({ ok: false as const, erro: String(e).slice(0, 200) }));
    await db.from("automacao_envios").update(r.ok ? { status: "aceita", mensagem_id: r.id ?? null } : { status: "falhou", erro: r.erro ?? "Falha no envio" }).eq("id", res.id);
    if (r.ok) enviados++;
  }
  return enviados;
}

/** Mensagens de fidelidade (aniversário, pontos, visitas restantes), cada uma com seu modelo aprovado. */
export async function processarFidelidade(limite = 100) {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { enviarWA, modeloAprovado } = await import("./whatsapp.server");
  const { MODELO_DO_TIPO, parametrosModelo } = await import("./fidelidade");
  const { MODELOS_WA } = await import("./whatsapp-modelos");
  const { data: cands, error } = await db.rpc("fidelidade_candidatos", { _limite: limite });
  if (error) throw new Error(error.message);
  const prontos = new Map<string, boolean>();
  let enviados = 0;
  for (const c of cands ?? []) {
    const tipo = c.tipo as keyof typeof MODELO_DO_TIPO;
    const modelo = MODELO_DO_TIPO[tipo];
    if (!modelo) continue;
    const k = `${c.barbearia_id}:${modelo}`;
    if (!prontos.has(k)) {
      const { data: cfg } = await db.from("whatsapp_config").select("ativo").eq("barbearia_id", c.barbearia_id).maybeSingle();
      prontos.set(k, !!cfg?.ativo && (await modeloAprovado(db as never, c.barbearia_id, modelo).catch(() => false)));
    }
    if (!prontos.get(k)) continue;
    const params = parametrosModelo({ tipo, nome: c.nome, profissional: c.profissional, barbearia: c.barbearia, saldo: c.saldo, faltam: c.faltam, recompensa: c.recompensa });
    const corpo = MODELOS_WA.find((m) => m.nome === modelo)?.corpo ?? "";
    const texto = params.reduce((t, v, i) => t.replaceAll(`{{${i + 1}}}`, v), corpo).slice(0, 1000);
    const { data: res, error: e1 } = await db.from("automacao_envios").insert({
      barbearia_id: c.barbearia_id, cliente_id: c.cliente_id, agendamento_id: c.agendamento_id,
      tipo, canal: "whatsapp", telefone: c.telefone, texto, status: "enviando",
    } as never).select("id").single();
    if (e1 || !res) continue;
    const r = await enviarWA(c.barbearia_id, c.telefone, {
      type: "template",
      template: { name: modelo, language: { code: "pt_BR" }, components: [{ type: "body", parameters: params.map((text) => ({ type: "text", text })) }] },
    }).catch((e) => ({ ok: false as const, erro: String(e).slice(0, 200), id: undefined }));
    await db.from("automacao_envios").update(r.ok ? { status: "aceita", mensagem_id: r.id ?? null } : { status: "falhou", erro: r.erro ?? "Falha no envio" }).eq("id", res.id);
    if (r.ok) enviados++;
  }
  return enviados;
}

/** Lembretes programados por cliente (semanal, quinzenal ou mensal). O banco escolhe os vencidos e já avança a próxima data. */
export async function processarLembretesProgramados(canal: Canal = canalWhatsApp, limite = 100) {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { TIPO_ENVIO } = await import("./lembretes-programados");
  const { data: cands, error } = await db.rpc("lembretes_programados_candidatos", { _limite: limite });
  if (error) throw new Error(error.message);
  const prontos = new Map<string, boolean>();
  let enviados = 0;
  for (const c of cands ?? []) {
    if (!prontos.has(c.barbearia_id)) prontos.set(c.barbearia_id, await canal.pronto(c.barbearia_id).catch(() => false));
    if (!prontos.get(c.barbearia_id)) {
      // canal fora do ar: devolve o vencimento para tentar de novo (o banco desiste depois de 12 h)
      await db.from("lembretes_programados").update({ proximo_envio: c.vencimento }).eq("id", c.id);
      continue;
    }
    const texto = montarTexto(c.texto, { nome: c.nome, barbeiro: c.barbeiro });
    if (!texto) continue;
    const { data: res, error: e1 } = await db.from("automacao_envios").insert({
      barbearia_id: c.barbearia_id, cliente_id: c.cliente_id, tipo: TIPO_ENVIO, canal: canal.nome, telefone: c.telefone, texto, status: "enviando",
    } as never).select("id").single();
    if (e1 || !res) continue;
    const r = await canal.enviar(c.barbearia_id, c.telefone, { nome: c.nome, barbearia: c.barbearia, texto })
      .catch((e) => ({ ok: false as const, erro: String(e).slice(0, 200) }));
    await db.from("automacao_envios").update(r.ok ? { status: "aceita", mensagem_id: r.id ?? null } : { status: "falhou", erro: r.erro ?? "Falha no envio" }).eq("id", res.id);
    if (r.ok) { enviados++; await db.from("lembretes_programados").update({ ultimo_envio: new Date().toISOString() }).eq("id", c.id); }
  }
  return enviados;
}
