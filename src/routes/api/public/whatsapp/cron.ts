import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

/** Agendador (a cada 5 min): retoma eventos, envia lembretes e aplica a retenção. */
export const Route = createFileRoute("/api/public/whatsapp/cron")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const negado = await authenticateCronRequest(request);
        if (negado) return negado;
        const { processarPendentes, enviarLembretes } = await import("@/lib/whatsapp.server");
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const pendentes = await processarPendentes();
        const lembretes = await enviarLembretes();
        const { data: apagadas } = await supabaseAdmin.rpc("wa_limpar_retencao");
        return Response.json({ pendentes, lembretes, apagadas });
      },
    },
  },
});
