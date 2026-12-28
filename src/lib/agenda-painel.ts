import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { ItemPedido } from "@/lib/itens";

export interface CelulaGrade {
  horario: string;
  barbeiro_id: string;
  livre: boolean;
}

/** Grade do dia calculada pelo banco (expediente por barbeiro, passo, folgas, agendamentos). */
export function useGradeDia(barbeariaId: string, dia: string, barbeiro: string | null) {
  return useQuery({
    queryKey: ["grade", barbeariaId, dia, barbeiro],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("painel_grade_dia", {
        _barbearia_id: barbeariaId,
        _data: dia,
        _barbeiro_id: barbeiro as string,
      });
      if (error) throw error;
      return (data ?? []) as CelulaGrade[];
    },
  });
}

/** Horários livres para um serviço — sempre calculados pelo banco. */
export function useHorariosLivres(
  barbeariaId: string,
  servico: string,
  barbeiro: string | null,
  dia: string,
  ativo: boolean,
  extra: { itens?: ItemPedido[]; agendamento?: string } = {},
) {
  return useQuery({
    queryKey: ["livres-painel", barbeariaId, servico, barbeiro, dia, extra],
    enabled: ativo && !!servico,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("buscar_horarios", {
        _barbearia_id: barbeariaId,
        _servico_id: servico,
        _barbeiro_id: barbeiro as string,
        _data: dia,
        ...(extra.itens ? { _itens: extra.itens } : {}),
        ...(extra.agendamento ? { _agendamento: extra.agendamento } : {}),
      } as never);
      if (error) throw error;
      return ((data ?? []) as { horario: string }[]).map((h) => h.horario);
    },
  });
}
