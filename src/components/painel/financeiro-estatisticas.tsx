import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowUpRight, Download, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { IndicadorFinanceiro } from "@/components/painel/financeiro-dashboard";
import { supabase } from "@/integrations/supabase/client";
import { brl } from "@/lib/tipos";
import { participacao, rankingPor } from "@/lib/financeiro-dashboard";
import { useTenant, useTermos } from "@/lib/tenant";
import { cap } from "@/lib/segmentos";
import type { ReactNode } from "react";

type Periodo = { inicio: string; fim: string };
type Resumo = Record<string, number | null>;
type MetricaCliente = { cliente_id: string; visitas: number; gasto: number; ticket_medio: number };
type Comissao = { bloqueado?: boolean; por_barbeiro: { id: string; nome: string; atendimentos: number; gerado: number; comissao: number; a_pagar: number }[] };
export type DesempenhoEquipe = { id: string; nome: string; atendimentos: number; faturamento: number; ticket_medio: number; ocupacao: number | null };

export function SecaoEstatistica({ titulo, detalhe, children }: { titulo: string; detalhe?: string; children: ReactNode }) {
  return <section className="min-w-0 border-t border-border py-5">
    <h2 className="font-display text-base font-semibold">{titulo}</h2>
    {detalhe && <p className="mt-1 text-xs text-muted-foreground">{detalhe}</p>}
    <div className="mt-4 min-w-0">{children}</div>
  </section>;
}

export function TabelaEstatistica({ titulo, colunas, linhas }: { titulo: string; colunas: string[]; linhas: { id: string; nome: string; valores: string[] }[] }) {
  const exportar = () => {
    const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
    const csv = [colunas, ...linhas.map((l) => [l.nome, ...l.valores])].map((l) => l.map(esc).join(";")).join("\n");
    const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = `${titulo}.csv`; a.click(); URL.revokeObjectURL(url);
  };
  return <SecaoEstatistica titulo={titulo}>
    {!linhas.length ? <p className="py-6 text-center text-sm text-muted-foreground">Sem registros para exibir.</p> : <>
      <div className="mb-2 flex justify-end"><Button variant="ghost" size="sm" onClick={exportar} aria-label={`Exportar ${titulo}`}><Download className="mr-1.5 size-4" />CSV</Button></div>
      <div className="hidden md:block"><table className="w-full table-fixed text-sm"><thead><tr className="border-b border-border text-muted-foreground">{colunas.map((c, i) => <th key={c} className={`pb-3 font-normal ${i ? "text-right" : "text-left"}`}>{c}</th>)}</tr></thead><tbody>{linhas.map((l, i) => <tr key={l.id} className="border-b border-border last:border-0"><td className="py-3 pr-3"><span className="mr-2 text-xs text-muted-foreground">{i + 1}.</span><span className="break-words font-medium">{l.nome}</span></td>{l.valores.map((v, j) => <td key={j} className="py-3 text-right tabular-nums">{v}</td>)}</tr>)}</tbody></table></div>
      <ol className="divide-y divide-border md:hidden">{linhas.map((l, i) => <li key={l.id} className="py-4 first:pt-0"><div className="flex min-w-0 items-start gap-3"><span className="grid size-7 shrink-0 place-items-center rounded-full bg-muted text-xs font-medium text-muted-foreground">{i + 1}</span><div className="min-w-0 flex-1"><p className="break-words text-sm font-semibold">{l.nome}</p><dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3">{l.valores.map((v, j) => <div key={j} className="min-w-0"><dt className="text-xs text-muted-foreground">{colunas[j + 1]}</dt><dd className="mt-1 break-words text-sm font-medium tabular-nums">{v}</dd></div>)}</dl></div></div></li>)}</ol>
    </>}
  </SecaoEstatistica>;
}

export function DesfechosAgenda({ kpis }: { kpis: Resumo }) {
  const itens = [{ nome: "Concluídos", quantidade: Number(kpis["atendimentos"] ?? 0), cor: "bg-success" }, { nome: "Cancelados", quantidade: Number(kpis["cancelamentos"] ?? 0), cor: "bg-muted-foreground" }, { nome: "Faltas", quantidade: Number(kpis["faltas"] ?? 0), cor: "bg-destructive" }];
  const total = itens.reduce((s, i) => s + i.quantidade, 0);
  return <SecaoEstatistica titulo="Desfecho dos agendamentos" detalhe="Atendimentos concluídos, cancelamentos e faltas no período. Pendentes e confirmados não entram nesta distribuição.">
    <div className="flex h-3 overflow-hidden rounded-sm bg-muted" role="img" aria-label={`Desfechos: ${itens.map((i) => `${i.quantidade} ${i.nome.toLowerCase()}`).join(", ")}`}>
      {itens.filter((i) => i.quantidade > 0).map((i) => <div key={i.nome} className={i.cor} style={{ width: `${participacao(i.quantidade, total)}%` }} />)}
    </div>
    <dl className="mt-5 grid gap-4 sm:grid-cols-3">{itens.map((i) => <div key={i.nome} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 sm:block"><dt className="flex items-center gap-2 text-sm text-muted-foreground"><span className={`size-2 shrink-0 rounded-full ${i.cor}`} />{i.nome}</dt><dd className="sm:mt-2"><strong className="text-lg tabular-nums">{i.quantidade}</strong><span className="ml-2 text-xs text-muted-foreground">{participacao(i.quantidade, total).toFixed(1).replace(".", ",")}%</span></dd></div>)}</dl>
  </SecaoEstatistica>;
}

export function EstatisticasClientes({ periodo, anterior }: { periodo: Periodo; anterior: Periodo }) {
  const { barbearia, clientes } = useTenant();
  const consultar = async (p: Periodo) => {
    const { data, error } = await supabase.rpc("clientes_resumo", { _barbearia_id: barbearia.id, _inicio: p.inicio, _fim: p.fim });
    if (error) throw error;
    return data as Resumo | null;
  };
  const atual = useQuery({ queryKey: ["clientes_resumo", barbearia.id, periodo], queryFn: () => consultar(periodo) });
  const ant = useQuery({ queryKey: ["clientes_resumo", barbearia.id, anterior], queryFn: () => consultar(anterior) });
  const metricas = useQuery({ queryKey: ["fin-clientes-ranking", barbearia.id], queryFn: async () => {
    const { data, error } = await supabase.rpc("clientes_metricas", { _barbearia_id: barbearia.id });
    if (error) throw error;
    return data as unknown as MetricaCliente[];
  } });
  if (atual.isPending) return <CarregandoEstatisticas />;
  if (atual.isError || atual.data === null) return <FalhaEstatisticas aoTentar={() => { void atual.refetch(); }} />;
  const r = atual.data ?? {}, a = ant.data ?? {};
  const n = (s: string) => Number(r[s] ?? 0), antes = (s: string) => Number(a[s] ?? 0);
  const total = n("novos") + n("recorrentes");
  const dados = [{ nome: "Anterior", novos: antes("novos"), recorrentes: antes("recorrentes") }, { nome: "Atual", novos: n("novos"), recorrentes: n("recorrentes") }];
  const ranking = rankingPor((metricas.data ?? []).filter((m) => m.visitas > 0), (m) => Number(m.gasto));
  return <div className="min-w-0 space-y-5">
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <IndicadorFinanceiro titulo="Clientes atendidos" valor={String(total)} atual={total} anterior={antes("novos") + antes("recorrentes")} icone={Users} destaque />
      <IndicadorFinanceiro titulo="Novos clientes" valor={String(n("novos"))} atual={n("novos")} anterior={antes("novos")} icone={Users} />
      <IndicadorFinanceiro titulo="Clientes recorrentes" valor={String(n("recorrentes"))} atual={n("recorrentes")} anterior={antes("recorrentes")} icone={Users} detalhe={`${participacao(n("recorrentes"), total).toFixed(1).replace(".", ",")}% dos clientes atendidos`} />
      <IndicadorFinanceiro titulo="Receita média por cliente" valor={r["valor_medio_cliente"] == null ? "—" : brl(n("valor_medio_cliente"))} atual={n("valor_medio_cliente")} anterior={antes("valor_medio_cliente")} />
    </div>
    <div className="grid gap-6 lg:grid-cols-2">
      <SecaoEstatistica titulo="Clientes novos e recorrentes" detalhe="Clientes com atendimento concluído, comparados ao período anterior.">
        {ant.isError ? <FalhaEstatisticas aoTentar={() => { void ant.refetch(); }} /> : ant.isPending ? <CarregandoEstatisticas /> : <><div className="mb-3 flex flex-wrap gap-4 text-xs text-muted-foreground"><span className="flex items-center gap-2"><span className="size-2 rounded-full bg-chart-2" />Novos</span><span className="flex items-center gap-2"><span className="size-2 rounded-full bg-chart-1" />Recorrentes</span></div><div className="h-64" role="img" aria-label="Comparação de clientes novos e recorrentes"><ResponsiveContainer width="100%" height="100%"><BarChart data={dados}><CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 4" /><XAxis dataKey="nome" axisLine={false} tickLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} /><YAxis allowDecimals={false} width={35} axisLine={false} tickLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} /><Tooltip contentStyle={{ background: "var(--popover)", color: "var(--popover-foreground)", borderColor: "var(--border)", borderRadius: 8 }} /><Bar dataKey="novos" name="Novos" fill="var(--chart-2)" radius={[4, 4, 0, 0]} maxBarSize={48} isAnimationActive={false} /><Bar dataKey="recorrentes" name="Recorrentes" fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={48} isAnimationActive={false} /></BarChart></ResponsiveContainer></div></>}
      </SecaoEstatistica>
      <SecaoEstatistica titulo="Retenção e relacionamento" detalhe="Retorno e recência do histórico completo de atendimentos.">
        <dl className="divide-y divide-border">{[["retorno_30", "Retorno em até 30 dias"], ["retorno_60", "Retorno em até 60 dias"], ["retorno_90", "Retorno em até 90 dias"]].map(([chave, label]) => <div key={chave} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-3 text-sm"><dt className="text-muted-foreground">{label}</dt><dd className="font-semibold tabular-nums">{chave && r[chave] != null ? `${n(chave).toFixed(1).replace(".", ",")}%` : "—"}</dd></div>)}<div className="grid grid-cols-2 gap-3 pt-5"><div><dt className="text-xs text-muted-foreground">Em risco · hoje</dt><dd className="mt-1 text-xl font-semibold text-warning">{n("em_risco")}</dd></div><div><dt className="text-xs text-muted-foreground">Inativos · hoje</dt><dd className="mt-1 text-xl font-semibold">{n("inativos")}</dd></div></div></dl>
        <Button variant="outline" className="mt-6" asChild><Link to="/painel/clientes">Ver clientes<ArrowUpRight className="ml-2 size-4" /></Link></Button>
      </SecaoEstatistica>
    </div>
    {metricas.isPending ? <CarregandoEstatisticas /> : metricas.isError ? <FalhaEstatisticas aoTentar={() => { void metricas.refetch(); }} /> : <TabelaEstatistica titulo="Top 10 clientes · histórico completo" colunas={["Cliente", "Visitas", "Receita", "Ticket médio"]} linhas={ranking.map((m) => ({ id: m.cliente_id, nome: clientes.find((c) => c.id === m.cliente_id)?.nome ?? "Cliente", valores: [String(m.visitas), brl(Number(m.gasto)), brl(Number(m.ticket_medio))] }))} />}
  </div>;
}

export function OcupacaoEquipe({ equipe }: { equipe: DesempenhoEquipe[] }) {
  const tt = useTermos();
  return <SecaoEstatistica titulo={`Ocupação por ${tt.profissional}`} detalhe="Horários reservados em relação ao expediente cadastrado. Não representa horas efetivamente trabalhadas.">
    {!equipe.length ? <p className="py-6 text-sm text-muted-foreground">Nenhum profissional neste período.</p> : <ul className="grid gap-x-8 gap-y-5 lg:grid-cols-2">{rankingPor(equipe, (e) => Number(e.ocupacao ?? 0)).map((e) => <li key={e.id} className="min-w-0"><div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 text-sm"><span className="min-w-0 break-words font-medium">{e.nome}</span><strong className="tabular-nums">{e.ocupacao == null ? "—" : `${Number(e.ocupacao).toFixed(1).replace(".", ",")}%`}</strong></div><progress aria-label={`Ocupação de ${e.nome}`} max={100} value={Math.max(0, Math.min(100, Number(e.ocupacao ?? 0)))} className="mt-2 h-2 w-full overflow-hidden rounded-sm [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-chart-2 [&::-moz-progress-bar]:bg-chart-2" /><p className="mt-1 text-xs text-muted-foreground">{e.ocupacao == null ? "Sem expediente cadastrado" : `${e.atendimentos} atendimentos concluídos`}</p></li>)}</ul>}
  </SecaoEstatistica>;
}

export function RankingComissoes({ periodo }: { periodo: Periodo }) {
  const { barbearia } = useTenant();
  const tt = useTermos();
  const { data, isPending, isError, refetch } = useQuery({ queryKey: ["fin-ranking-comissoes", barbearia.id, periodo], queryFn: async () => {
    const { data, error } = await supabase.rpc("comissoes_relatorio", { _barbearia_id: barbearia.id, _inicio: periodo.inicio, _fim: periodo.fim });
    if (error) throw error;
    return data as unknown as Comissao | null;
  } });
  if (isPending) return <CarregandoEstatisticas />;
  if (isError) return <FalhaEstatisticas aoTentar={() => { void refetch(); }} />;
  if (!data || data.bloqueado) return null;
  const linhas = rankingPor(data.por_barbeiro.filter((p) => Number(p.comissao) > 0), (p) => Number(p.comissao));
  return <TabelaEstatistica titulo="Top 10 por comissão" colunas={[cap(tt.profissional), "Atendimentos", "Receita de serviços", "Comissão", "A pagar"]} linhas={linhas.map((p) => ({ id: p.id, nome: p.nome, valores: [String(p.atendimentos), brl(Number(p.gerado)), brl(Number(p.comissao)), brl(Number(p.a_pagar))] }))} />;
}

function CarregandoEstatisticas() {
  return <div role="status" aria-label="Carregando estatísticas" className="grid gap-3 sm:grid-cols-2">{[0, 1].map((i) => <div key={i} className="h-32 animate-pulse rounded-lg bg-muted motion-reduce:animate-none" />)}</div>;
}
function FalhaEstatisticas({ aoTentar }: { aoTentar: () => void }) {
  return <div role="alert" className="py-5 text-sm"><p className="mb-3 text-muted-foreground">Não foi possível carregar estas estatísticas.</p><Button variant="outline" onClick={aoTentar}>Tentar novamente</Button></div>;
}