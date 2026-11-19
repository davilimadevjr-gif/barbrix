import { useQuery } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

/** Aviso quando a Meta indica que falta forma de pagamento na conta do WhatsApp Business. */
export function AvisoPagamentoWA({ barbeariaId }: { barbeariaId: string }) {
  const { data } = useQuery({
    queryKey: ["wa-pagamento", barbeariaId],
    refetchInterval: 60_000,
    queryFn: async () => (await supabase.from("whatsapp_config").select("alerta_pagamento, alerta_pagamento_em").eq("barbearia_id", barbeariaId).maybeSingle()).data,
  });
  if (!data?.alerta_pagamento) return null;
  return (
    <div role="alert" className="flex gap-3 rounded-2xl border border-destructive/40 bg-destructive/10 p-4 text-sm">
      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
      <div>
        <p className="font-semibold text-destructive">WhatsApp sem forma de pagamento na Meta</p>
        <p className="mt-1 text-foreground/80">
          {data.alerta_pagamento} Enquanto isso, lembretes e mensagens iniciadas pela barbearia podem não ser entregues.
        </p>
        <a href="https://business.facebook.com/latest/whatsapp_manager" target="_blank" rel="noreferrer" className="mt-2 inline-block font-medium underline">
          Abrir WhatsApp Manager
        </a>
      </div>
    </div>
  );
}
