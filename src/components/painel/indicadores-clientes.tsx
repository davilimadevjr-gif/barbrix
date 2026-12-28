import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { brl } from "@/lib/tipos";

interface Indicadores {
  novos: number;
  recorrentes: number;
  a_receber: number;
  a_receber_qtd: number;
}

export function IndicadoresClientes({ barbeariaId, inicio, fim }: { barbeariaId: string; inicio: string; fim: string }) {
  const { data, isError } = useQuery({
    queryKey: ["indicadores_clientes", barbeariaId, inicio, fim],
    queryFn: async () => {
      const rpc = supabase.rpc.bind(supabase) as unknown as (fn: string, a: object) => Promise<{ data: unknown; error: unknown }>;
      const { data, error } = await rpc("indicadores_clientes", { _barbearia_id: barbeariaId, _inicio: inicio, _fim: fim });
      if (error) throw error;
      return data as Indicadores | null;
    },
  });
  if (isError) return <p className="text-xs text-destructive">Não foi possível carregar os indicadores de clientes.</p>;
  if (!data) return null;
  const itens = [
    ["Clientes novos", String(data.novos), "Primeiro atendimento no período"],
    ["Clientes recorrentes", String(data.recorrentes), "Já tinham sido atendidos antes"],
    ["A receber", brl(Number(data.a_receber)), `${data.a_receber_qtd} concluído(s) sem forma de pagamento`],
  ] as const;
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {itens.map(([titulo, valor, detalhe]) => (
        <div key={titulo} className="rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-soft)]">
          <p className="text-xs text-muted-foreground">{titulo}</p>
          <p className="mt-1 font-display text-lg font-bold">{valor}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">{detalhe}</p>
        </div>
      ))}
    </div>
  );
}
