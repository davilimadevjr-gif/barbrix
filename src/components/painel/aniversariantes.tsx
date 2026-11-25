import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Cake, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/lib/tenant";
import { telefoneCanonico } from "@/lib/telefone";
import { mensagemAniversario } from "@/lib/aniversario";

export type Aniversariante = { cliente_id: string; nome: string; whatsapp: string; dia: string; dias: number; origem: string | null; optout: boolean; profissional: string | null; pontos: number | null };
export type ResumoAniversarios = { total: number; com_aniversario: number; lista: Aniversariante[] };
type Periodo = "hoje" | "semana" | "mes";

export function useAniversariantes(periodo: Periodo) {
  const { barbearia } = useTenant();
  return useQuery({
    queryKey: ["aniversariantes", barbearia.id, periodo], staleTime: 5 * 60_000,
    queryFn: async () => { const r = await supabase.rpc("aniversariantes", { _periodo: periodo }); if (r.error) throw r.error; return r.data as unknown as ResumoAniversarios; },
  });
}

const quando = (d: number) => (d === 0 ? "Hoje" : d === 1 ? "Amanhã" : `Em ${d} dias`);

/** Cartão do Início: aniversariantes de hoje/semana/mês e cobertura de datas. */
export function CartaoAniversariantes() {
  const { barbearia } = useTenant();
  const [periodo, setPeriodo] = useState<Periodo>("semana");
  const { data, isPending, isError } = useAniversariantes(periodo);
  const pct = data && data.total ? Math.round((data.com_aniversario / data.total) * 100) : 0;
  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 font-display text-lg font-semibold"><Cake className="h-5 w-5 text-brand" /> Aniversariantes</p>
        <div role="tablist" className="flex rounded-full bg-muted p-0.5 text-xs">
          {([["hoje", "Hoje"], ["semana", "Esta semana"], ["mes", "Este mês"]] as const).map(([k, t]) => (
            <button key={k} role="tab" aria-selected={periodo === k} onClick={() => setPeriodo(k)} className={`rounded-full px-3 py-1.5 ${periodo === k ? "bg-card font-medium shadow-sm" : "text-muted-foreground"}`}>{t}</button>
          ))}
        </div>
      </div>
      {data && <div className="mt-3">
        <div className="flex justify-between text-xs text-muted-foreground"><span>{data.com_aniversario} de {data.total} clientes com aniversário</span><span>{pct}%</span></div>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} /></div>
      </div>}
      {isError ? <p className="mt-4 text-sm text-destructive">Não foi possível carregar.</p>
        : isPending ? <p className="mt-4 text-sm text-muted-foreground">Carregando…</p>
        : !data.lista.length ? <p className="mt-4 text-sm text-muted-foreground">Nenhum aniversariante {periodo === "hoje" ? "hoje" : periodo === "semana" ? "nos próximos 7 dias" : "este mês"}. Os clientes podem informar a data ao agendar.</p>
        : <ul className="mt-4 divide-y divide-border">
          {data.lista.slice(0, 8).map((a) => (
            <li key={a.cliente_id} className="flex items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{a.nome}</p>
                <p className="truncate text-xs text-muted-foreground">{a.dia} · {quando(a.dias)}{a.profissional ? ` · ${a.profissional}` : ""}{a.pontos != null ? ` · ${a.pontos} pts` : ""}</p>
              </div>
              {a.whatsapp && <Button size="sm" variant="outline" className="rounded-full" asChild>
                <a href={`https://wa.me/${telefoneCanonico(a.whatsapp)}?text=${encodeURIComponent(mensagemAniversario(a.nome, barbearia.nome, a.pontos))}`} target="_blank" rel="noopener noreferrer" aria-label={`Parabenizar ${a.nome} no WhatsApp`}><MessageCircle className="h-4 w-4 sm:mr-1" /><span className="hidden sm:inline">Parabenizar</span></a>
              </Button>}
            </li>
          ))}
        </ul>}
      <Link to="/painel/clientes" search={{ aba: "aniversariantes" }} className="mt-3 inline-block text-sm text-brand underline-offset-2 hover:underline">Ver todos os aniversariantes</Link>
    </div>
  );
}

/** Telefones de quem faz aniversário nos próximos 7 dias (bolo na agenda). */
export function useAnivSemana() {
  const { data } = useAniversariantes("semana");
  return useMemo(() => new Set((data?.lista ?? []).map((a) => a.whatsapp)), [data]);
}
