import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { EstadoWA } from "./whatsapp.server";

type Ctx = { supabase: import("@supabase/supabase-js").SupabaseClient; userId: string };
async function minhaBarbearia(ctx: Ctx) {
  const { data } = await ctx.supabase.from("barbearias").select("id").eq("owner_id", ctx.userId).order("created_at").limit(1).maybeSingle();
  return (data as { id: string } | null)?.id ?? null;
}

const FORA_DO_AR = "O serviço do WhatsApp está fora do ar. Tente de novo em instantes.";

const daMinhaSessao = async (ctx: Ctx, metodo: "GET" | "POST" | "DELETE", acao = ""): Promise<EstadoWA> => {
  const b = await minhaBarbearia(ctx);
  if (!b) return { status: "desconectado", erro: "Estabelecimento não encontrado." };
  const { chamarWorker } = await import("./whatsapp.server");
  return chamarWorker<EstadoWA>(metodo, `/sessoes/${b}${acao}`).catch((e) => {
    console.error("sessão do WhatsApp", e);
    return { status: "desconectado", erro: FORA_DO_AR };
  });
};

/** Situação da conexão e, enquanto pareia, o QR Code. */
export const estadoWA = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(({ context }) => daMinhaSessao(context as Ctx, "GET"));

export const conectarWA = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(({ context }) => daMinhaSessao(context as Ctx, "POST", "/conectar"));

export const desconectarWA = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const r = await daMinhaSessao(context as Ctx, "DELETE");
    const b = await minhaBarbearia(context as Ctx);
    if (b && !r.erro) {
      const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
      await db.from("whatsapp_config").update({ verificado_em: null, ultimo_erro: null }).eq("barbearia_id", b);
    }
    return r;
  });

/** Resposta da equipe pela caixa Conversas. */
export const responderConversa = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ conversa_id: z.string().uuid(), texto: z.string().trim().min(1).max(4000) }).parse(i))
  .handler(async ({ data, context }) => {
    // RLS: só enxerga conversas da própria barbearia
    const { data: c } = await (context as Ctx).supabase.from("conversas").select("id, barbearia_id, telefone, canal").eq("id", data.conversa_id).maybeSingle();
    const conv = c as { id: string; barbearia_id: string; telefone: string; canal: string } | null;
    if (!conv || conv.canal !== "whatsapp") return { ok: false, erro: "Conversa não encontrada." };
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { enviarEGravar } = await import("./whatsapp.server");
    await db.from("conversas").update({ status: "humano", handoff_visto: true }).eq("id", conv.id);
    const r = await enviarEGravar(conv.barbearia_id, conv.id, conv.telefone, data.texto, "humano");
    return r.ok ? { ok: true } : { ok: false, erro: r.erro };
  });
