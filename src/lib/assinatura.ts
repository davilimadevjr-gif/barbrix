import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface Situacao {
  acesso: "liberado" | "carencia" | "leitura";
  acesso_livre?: boolean;
  plano_vigente: "trial" | "mensal" | "pro";
  barbeiros_ativos: number;
  limites: {
    nome: string;
    max_barbeiros: number | null;
    ia_conversas_mes: number;
    relatorios: boolean;
    comissao_automatica: boolean;
    multi_unidades: boolean;
    atendente_ia: boolean;
  };
  assinatura: {
    plano: string;
    status: string;
    trial_ends_at: string | null;
    current_period_end: string | null;
    cancel_at_period_end: boolean;
    past_due_desde: string | null;
    stripe_subscription_id: string | null;
    environment: string;
  } | null;
}

export function useSituacao(barbeariaId: string) {
  return useQuery({
    queryKey: ["situacao-assinatura", barbeariaId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("situacao_assinatura", { _id: barbeariaId });
      if (error) throw error;
      return data as unknown as Situacao | null;
    },
    staleTime: 30_000,
  });
}

export const dataBR = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Fortaleza" }) : "—";

// Provisório até o dono informar o número oficial.
export const WHATSAPP_COMERCIAL = "5585999683515";
