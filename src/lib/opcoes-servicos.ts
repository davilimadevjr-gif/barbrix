import { useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Adicional, Servico, Variacao } from "./tipos";

// Tabelas da migração 0039 ainda não estão nos tipos gerados.
export const bancoNovo = supabase as unknown as {
  from: (tabela: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
  rpc: (fn: string, args: object) => Promise<{ data: unknown; error: { message: string } | null }>;
};

export interface OpcoesServicos {
  variacoes: (Variacao & { servico_id: string })[];
  adicionais: (Adicional & { ativo: boolean })[];
  ligacoes: { servico_id: string; adicional_id: string }[];
  combos: { combo_id: string; servico_id: string }[];
  categorias: { nome: string; ordem: number }[];
}

export function juntarOpcoes(servicos: Servico[], o: OpcoesServicos): Servico[] {
  const ordem = new Map(o.categorias.map((c) => [c.nome, c.ordem]));
  return servicos
    .map((s) => ({
      ...s,
      variacoes: o.variacoes.filter((v) => v.servico_id === s.id),
      adicionais: o.adicionais.filter((a) => a.ativo && o.ligacoes.some((l) => l.servico_id === s.id && l.adicional_id === a.id)),
      inclui: o.combos.filter((c) => c.combo_id === s.id).map((c) => servicos.find((x) => x.id === c.servico_id)?.nome ?? ""),
    }))
    .sort((a, b) => (ordem.get(a.categoria) ?? 999) - (ordem.get(b.categoria) ?? 999) || a.categoria.localeCompare(b.categoria, "pt-BR"));
}

export function useOpcoesServicos(barbeariaId: string, servicos: Servico[]) {
  const qc = useQueryClient();
  const chave = ["opcoes-servicos", barbeariaId];
  const q = useQuery({
    queryKey: chave,
    queryFn: async (): Promise<OpcoesServicos> => {
      const ler = async (tabela: string, ordem: string) => {
        const { data, error } = await bancoNovo.from(tabela).select("*").eq("barbearia_id", barbeariaId).order(ordem);
        if (error) throw error;
        return data ?? [];
      };
      const [variacoes, adicionais, ligacoes, combos, categorias] = await Promise.all([
        ler("servico_variacoes", "ordem"),
        ler("adicionais", "created_at"),
        ler("servico_adicionais", "servico_id"),
        ler("combo_itens", "combo_id"),
        ler("servico_categorias", "ordem"),
      ]);
      return { variacoes, adicionais, ligacoes, combos, categorias };
    },
  });
  const opcoes: OpcoesServicos = q.data ?? { variacoes: [], adicionais: [], ligacoes: [], combos: [], categorias: [] };
  const completos = useMemo(() => juntarOpcoes(servicos, opcoes), [servicos, q.data]); // eslint-disable-line react-hooks/exhaustive-deps
  return { opcoes, servicos: completos, erro: q.isError, pronto: q.isSuccess, recarregar: () => qc.invalidateQueries({ queryKey: chave }) };
}
