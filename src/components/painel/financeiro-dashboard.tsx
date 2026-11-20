import { useState } from "react";
import { Area, Bar, CartesianGrid, Cell, ComposedChart, Legend, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowDownRight, ArrowUpRight, Banknote, CircleDollarSign, Receipt, Scissors, ShoppingBag, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { brl } from "@/lib/tipos";
import { serieComparativa, variacaoFinanceira, type DiaFinanceiro } from "@/lib/financeiro-dashboard";

const CORES = ["var(--chart-2)", "var(--chart-1)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"];
const compacto = (v: number) => new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 }).format(v);
const dataBR = (iso: string) => iso.slice(5).split("-").reverse().join("/");
const tooltipStyle = { background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--popover-foreground)", fontSize: 12 };

export function IndicadorFinanceiro({ titulo, valor, atual, anterior, icone: Icone = CircleDollarSign, destaque = false, detalhe }: {
  titulo: string; valor: string; atual: number; anterior: number; icone?: typeof CircleDollarSign; destaque?: boolean; detalhe?: string;
}) {
  const variacao = variacaoFinanceira(atual, anterior);
  return <article className={`min-w-0 rounded-lg border p-4 ${destaque ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card"}`}>
    <div className="flex items-center justify-between gap-2"><p className={`text-xs font-medium ${destaque ? "text-primary-foreground/80" : "text-muted-foreground"}`}>{titulo}</p><Icone className={`h-4 w-4 shrink-0 ${destaque ? "text-brand" : "text-muted-foreground"}`} /></div>
    <p className="mt-3 break-words font-display text-2xl font-bold tabular-nums">{valor}</p>
    <div className={`mt-3 flex flex-wrap items-center gap-1 text-xs ${destaque ? "text-primary-foreground/80" : "text-muted-foreground"}`}>
      {variacao === null ? <span>Sem base anterior</span> : <><span className={`inline-flex items-center gap-0.5 font-medium ${variacao === 0 ? "" : variacao > 0 ? "text-success" : "text-destructive"}`}>{variacao >= 0 ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}{Math.abs(variacao).toFixed(1).replace(".", ",")}%</span><span>vs. anterior</span></>}
    </div>
    {detalhe && <p className={`mt-1 text-xs ${destaque ? "text-primary-foreground/70" : "text-muted-foreground"}`}>{detalhe}</p>}
  </article>;
}

export function IndicadoresDashboard({ kpis, anteriores, dias, dono }: { kpis: Record<string, number | null>; anteriores: Record<string, number | null>; dias: number; dono: boolean }) {
  const n = (k: string) => Number(kpis[k] ?? 0), a = (k: string) => Number(anteriores[k] ?? 0);
  const fat = n("faturamento_servicos") + n("faturamento_loja"), ant = a("faturamento_servicos") + a("faturamento_loja");
  const atend = n("atendimentos"), pedidos = n("pedidos"), qtdAnt = a("atendimentos") + a("pedidos");
  const resultado = fat - n("despesas"), margem = fat ? resultado / fat * 100 : null;
  return <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
    <IndicadorFinanceiro titulo="Faturamento total" valor={brl(fat)} atual={fat} anterior={ant} icone={CircleDollarSign} destaque detalhe={`${brl(dias > 0 ? fat / dias : 0)} / dia`} />
    {dono ? <IndicadorFinanceiro titulo="Resultado do período" valor={brl(resultado)} atual={resultado} anterior={ant - a("despesas")} icone={TrendingUp} detalhe={margem === null ? "Margem —" : `Margem ${margem.toFixed(1).replace(".", ",")}% · antes de custos não lançados`} /> : <IndicadorFinanceiro titulo="Receita de serviços" valor={brl(n("faturamento_servicos"))} atual={n("faturamento_servicos")} anterior={a("faturamento_servicos")} icone={Banknote} />}
    <IndicadorFinanceiro titulo="Ticket por venda" valor={brl(atend + pedidos ? fat / (atend + pedidos) : 0)} atual={atend + pedidos ? fat / (atend + pedidos) : 0} anterior={qtdAnt ? ant / qtdAnt : 0} icone={Receipt} detalhe={`${atend + pedidos} atendimentos + vendas de produtos`} />
    <IndicadorFinanceiro titulo="Atendimentos concluídos" valor={String(atend)} atual={atend} anterior={a("atendimentos")} icone={Scissors} detalhe={`${brl(n("faturamento_servicos"))} em serviços`} />
    <IndicadorFinanceiro titulo="Receita da loja" valor={brl(n("faturamento_loja"))} atual={n("faturamento_loja")} anterior={a("faturamento_loja")} icone={ShoppingBag} detalhe={`${pedidos} vendas de produtos`} />
    {dono ? <IndicadorFinanceiro titulo="Despesas registradas" valor={brl(n("despesas"))} atual={n("despesas")} anterior={a("despesas")} icone={Banknote} detalhe="Somente lançamentos do período" /> : <IndicadorFinanceiro titulo="Receita média por dia" valor={brl(dias ? fat / dias : 0)} atual={dias ? fat / dias : 0} anterior={dias ? ant / dias : 0} icone={Banknote} />}
  </div>;
}

export function GraficoEvolucao({ serie, anterior }: { serie: DiaFinanceiro[]; anterior: DiaFinanceiro[] }) {
  const [modo, setModo] = useState("receita");
  const dados = serieComparativa(serie, anterior);
  const vazio = !dados.some((d) => d.total > 0 || Number(d.anterior) > 0 || d.atendimentos > 0);
  return <>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap gap-4 text-xs text-muted-foreground"><span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-chart-2" />{modo === "receita" ? "Serviços" : "Atendimentos"}</span>{modo === "receita" && <><span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-chart-1" />Loja</span><span className="flex items-center gap-1.5"><span className="h-0.5 w-3 bg-muted-foreground" />Período anterior</span></>}</div>
      <div className="flex gap-1 rounded-md bg-muted p-1" aria-label="Visualização da evolução"><Button size="sm" variant={modo === "receita" ? "secondary" : "ghost"} onClick={() => setModo("receita")}>Receita</Button><Button size="sm" variant={modo === "volume" ? "secondary" : "ghost"} onClick={() => setModo("volume")}>Atendimentos</Button></div>
    </div>
    <div className="h-72 min-w-0" role="img" aria-label="Gráfico da evolução diária do faturamento e comparação com período anterior">
      <ResponsiveContainer width="100%" height="100%"><ComposedChart data={dados} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="var(--border)" strokeDasharray="3 4" vertical={false} />
        <XAxis dataKey="dia" tickFormatter={dataBR} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={35} />
        <YAxis tickFormatter={compacto} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} width={44} axisLine={false} tickLine={false} allowDecimals={modo === "receita"} domain={[0, "auto"]} />
        <Tooltip contentStyle={tooltipStyle} labelFormatter={(v) => dataBR(String(v))} formatter={(v: number) => modo === "receita" ? brl(v) : `${v} atendimentos`} />
        {modo === "receita" ? <><Area type="monotone" dataKey="servicos" name="Serviços" stackId="receita" stroke="var(--chart-2)" fill="var(--chart-2)" fillOpacity={0.15} strokeWidth={2.5} isAnimationActive={false} /><Area type="monotone" dataKey="loja" name="Loja" stackId="receita" stroke="var(--chart-1)" fill="var(--chart-1)" fillOpacity={0.12} strokeWidth={2} isAnimationActive={false} /><Line type="monotone" dataKey="anterior" name="Período anterior" stroke="var(--muted-foreground)" strokeDasharray="5 5" dot={false} strokeWidth={1.5} isAnimationActive={false} /></> : <Bar dataKey="atendimentos" name="Atendimentos" fill="var(--chart-2)" radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false} />}
      </ComposedChart></ResponsiveContainer>
    </div>
    {vazio && <p className="mt-2 text-center text-xs text-muted-foreground">Nenhuma receita ou atendimento concluído nos períodos selecionados.</p>}
  </>;
}

export function GraficoDistribuicao({ dados, total, rotulo = "Faturamento" }: { dados: { nome: string; valor: number }[]; total: number; rotulo?: string }) {
  const positivos = dados.filter((d) => d.valor > 0);
  return <div>
    <div className="relative mx-auto h-52 max-w-72" role="img" aria-label={`Distribuição de ${rotulo.toLowerCase()}`}>
      <ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={positivos.length ? positivos : [{ nome: "Sem receita", valor: 1 }]} dataKey="valor" nameKey="nome" innerRadius={70} outerRadius={90} paddingAngle={positivos.length > 1 ? 4 : 0} stroke="none" isAnimationActive={false}>{(positivos.length ? positivos : [null]).map((_, i) => <Cell key={i} fill={positivos.length ? CORES[i % CORES.length] : "var(--muted)"} />)}</Pie>{positivos.length > 0 && <Tooltip formatter={(v: number) => brl(v)} contentStyle={tooltipStyle} />}</PieChart></ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"><span className="text-xs text-muted-foreground">{rotulo}</span><strong className="mt-1 font-display text-lg tabular-nums">{brl(total)}</strong></div>
    </div>
    <ul className="space-y-3">{dados.map((d, i) => <li key={d.nome} className="flex items-center gap-2 text-sm"><span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: CORES[i % CORES.length] }} /><span className="min-w-0 flex-1 truncate">{d.nome}</span><span className="text-xs text-muted-foreground">{total ? (d.valor / total * 100).toFixed(1).replace(".", ",") : "0"}%</span><span className="font-medium tabular-nums">{brl(d.valor)}</span></li>)}</ul>
  </div>;
}

export function GraficoResultado({ faturamento, despesas, anterior }: { faturamento: number; despesas: number; anterior: { faturamento: number; despesas: number } }) {
  const dados = [{ nome: "Receita", atual: faturamento, anterior: anterior.faturamento }, { nome: "Despesas", atual: despesas, anterior: anterior.despesas }, { nome: "Resultado", atual: faturamento - despesas, anterior: anterior.faturamento - anterior.despesas }];
  return <div className="h-56" role="img" aria-label="Comparação de receita, despesas e resultado"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={dados} margin={{ top: 16, left: 0, right: 8 }}><CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 4" /><XAxis dataKey="nome" axisLine={false} tickLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} /><YAxis width={45} tickFormatter={compacto} axisLine={false} tickLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} /><Tooltip formatter={(v: number) => brl(v)} contentStyle={tooltipStyle} /><Legend iconType="circle" iconSize={7} wrapperStyle={{ fontSize: 11 }} /><Bar dataKey="anterior" name="Anterior" fill="var(--muted-foreground)" fillOpacity={0.3} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} /><Bar dataKey="atual" name="Atual" fill="var(--chart-2)" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} /></ComposedChart></ResponsiveContainer></div>;
}