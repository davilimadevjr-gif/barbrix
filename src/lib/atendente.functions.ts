import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Simulador do painel: mesmo backend do WhatsApp, canal 'simulador'. A barbearia é a do usuário logado. */
export const simularMensagem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z
      .object({
        telefone: z.string().min(10).max(20),
        texto: z.string().min(1).max(1000),
        falharFerramenta: z.string().max(40).optional(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const { data: b } = await context.supabase
      .from("barbearias")
      .select("id")
      .eq("owner_id", context.userId)
      .order("created_at")
      .limit(1)
      .maybeSingle();
    if (!b) return { ok: false, erro: "Estabelecimento não encontrado." };
    const { processarTurno } = await import("./atendente.server");
    return processarTurno({ barbeariaId: b.id, canal: "simulador", ...data });
  });
