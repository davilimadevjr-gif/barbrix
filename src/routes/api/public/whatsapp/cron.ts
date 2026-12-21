import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

/** Agendador (a cada 5 min): retoma eventos, envia lembretes, automações e aplica a retenção. */
export const Route = createFileRoute("/api/public/whatsapp/cron")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const negado = await authenticateCronRequest(request);
        if (negado) return negado;
        const { processarPendentes, enviarLembretes, atualizarModelosPendentes } = await import("@/lib/whatsapp.server");
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const pendentes = await processarPendentes();
        const modelos = await atualizarModelosPendentes().catch(() => 0);
        const lembretes = await enviarLembretes();
        const { processarAutomacoes } = await import("@/lib/automacoes.server");
        const automacoes = await processarAutomacoes().catch((e) => { console.error("automacoes", e); return 0; });
        const { processarFidelidade } = await import("@/lib/automacoes.server");
        const fidelidade = await processarFidelidade().catch((e) => { console.error("fidelidade", e); return 0; });
        const { processarLembretesProgramados } = await import("@/lib/automacoes.server");
        const programados = await processarLembretesProgramados().catch((e) => { console.error("lembretes programados", e); return 0; });
        const { data: apagadas } = await supabaseAdmin.rpc("wa_limpar_retencao");
        return Response.json({ pendentes, modelos, lembretes, automacoes, fidelidade, programados, apagadas });
      },
    },
  },
});
