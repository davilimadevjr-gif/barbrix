import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowDown, ArrowUp, Download, Plus, RefreshCw, Settings2, Trash2, Trophy } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/painel/page-header";
import { Campo, FormDialog } from "@/components/painel/form-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { GraficoDistribuicao, GraficoEvolucao, GraficoResultado, IndicadoresDashboard } from "@/components/painel/financeiro-dashboard";
import { despesasPorCategoria } from "@/lib/financeiro-dashboard";
import { supabase } from "@/integrations/supabase/client";
import { useSessao } from "@/lib/auth";
import { brl, FUSO_PADRAO } from "@/lib/tipos";
import { useTenant, useTermos } from "@/lib/tenant";
import { cap } from "@/lib/segmentos";

export const Route = createFileRoute("/painel/financeiro")({
  head: () => ({
    meta: [
      { title: "Dashboard financeiro — Barbrix" },
      { name: "description", content: "Dashboard de receitas, despesas, resultado e desempenho do estabelecimento com gráficos e comparação por período." },
      { property: "og:title", content: "Dashboard financeiro — Barbrix" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:description", content: "Receitas, despesas, resultado e desempenho da equipe em um dashboard financeiro." },
    ],
  }),
  component: Financeiro,
});

type Rel = {
  bloqueado?: boolean; dono: boolean;
  kpis: Record<string, number | null>;
  serie: { dia: string; servicos: number; loja: number; atendimentos: number }[];
  por_servico: { nome: string; quantidade: number; faturamento: number }[];
  por_pagamento: { forma: string; valor: number; quantidade: number }[];
  mapa_calor: { dia_semana: number; hora: number; quantidade: number }[];
  equipe: { id: string; nome: string; atendimentos: number; faturamento: number; ticket_medio: number; ocupacao: number | null }[];
  loja: { pedidos_status: Record<string, number>; mais_vendidos: { nome: string; quantidade: number; faturamento: number }[]; estoque_baixo: { nome: string; estoque: number; minimo: number }[] };
};

const FORMAS: Record<string, string> = { dinheiro: "Dinheiro", pix: "Pix", debito: "Débito", credito: "Crédito", outro: "Outro", nao_informado: "Não informado" };
const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

// Blocos personalizáveis: id, aba, nome
const BLOCOS = [
  { id: "kpis", aba: "geral", nome: "Indicadores (cards)" },
  { id: "evolucao", aba: "geral", nome: "Evolução diária" },
  { id: "composicao", aba: "geral", nome: "Composição da receita" },
  { id: "resultado", aba: "geral", nome: "Comparativo de resultado" },
  { id: "resumo_servicos", aba: "geral", nome: "Principais serviços" },
  { id: "resumo_pagamentos", aba: "geral", nome: "Distribuição de pagamentos" },
  { id: "despesas", aba: "geral", nome: "Despesas e lucro" },
  { id: "por_servico", aba: "barbearia", nome: "Faturamento por serviço" },
  { id: "mais_vendidos_srv", aba: "barbearia", nome: "Serviços mais vendidos" },
  { id: "mapa", aba: "barbearia", nome: "Mapa de calor (dia x hora)" },
  { id: "pagamento", aba: "barbearia", nome: "Formas de pagamento" },
  { id: "cancelamentos", aba: "barbearia", nome: "Ocupação, cancelamentos e faltas" },
  { id: "loja_kpis", aba: "loja", nome: "Indicadores da loja" },
  { id: "produtos", aba: "loja", nome: "Produtos mais vendidos" },
  { id: "pedidos", aba: "loja", nome: "Pedidos" },
  { id: "estoque", aba: "loja", nome: "Estoque baixo" },
  { id: "destaque", aba: "equipe", nome: "Destaque do período" },
  { id: "ranking", aba: "equipe", nome: "Ranking da equipe" },
] as const;
type IdBloco = (typeof BLOCOS)[number]["id"];
type Prefs = { ordem: IdBloco[]; ocultos: IdBloco[] };

function dataNo(fuso: string, d = new Date()) { return d.toLocaleDateString("en-CA", { timeZone: fuso }); }
function addDias(iso: string, n: number) { const x = new Date(`${iso}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
function diffDias(a: string, b: string) { return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5); }
const br = (iso: string) => iso.split("-").reverse().slice(0, 2).join("/");

function baixarCSV(nome: string, linhas: (string | number)[][]) {
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const blob = new Blob(["\ufeff" + linhas.map((l) => l.map((v) => esc(typeof v === "number" ? String(v).replace(".", ",") : v)).join(";")).join("\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = nome; a.click();
}

function Financeiro() {
  const { barbearia, produtos, barbeiros, recarregar } = useTenant();
  const tt = useTermos();
  const { user } = useSessao();
  const qc = useQueryClient();
  const fuso = barbearia.fuso ?? FUSO_PADRAO;
  const hoje = dataNo(fuso);
  const [preset, setPreset] = useState("30");
  const [custom, setCustom] = useState({ inicio: addDias(hoje, -29), fim: hoje });
  const periodo = useMemo(() => {
    if (preset === "hoje") return { inicio: hoje, fim: hoje };
    if (preset === "7") return { inicio: addDias(hoje, -6), fim: hoje };
    if (preset === "30") return { inicio: addDias(hoje, -29), fim: hoje };
    if (preset === "mes") return { inicio: `${hoje.slice(0, 8)}01`, fim: hoje };
    return custom;
  }, [preset, custom, hoje]);
  const anterior = useMemo(() => {
    const n = diffDias(periodo.inicio, periodo.fim) + 1;
    return { inicio: addDias(periodo.inicio, -n), fim: addDias(periodo.inicio, -1) };
  }, [periodo]);

  const buscar = async (p: { inicio: string; fim: string }) => {
    const { data, error } = await supabase.rpc("fin_relatorio", { _barbearia_id: barbearia.id, _inicio: p.inicio, _fim: p.fim });
    if (error) throw error;
    return data as unknown as Rel | null;
  };
  const { data: rel, isPending, isError, refetch, isFetching } = useQuery({ queryKey: ["fin", barbearia.id, periodo], queryFn: () => buscar(periodo) });
  const { data: ant } = useQuery({ queryKey: ["fin", barbearia.id, anterior], queryFn: () => buscar(anterior) });
  const { data: despesas } = useQuery({
    queryKey: ["despesas", barbearia.id, periodo],
    queryFn: async () => (await supabase.from("despesas").select("*").eq("barbearia_id", barbearia.id).gte("data", periodo.inicio).lte("data", periodo.fim).order("data", { ascending: false })).data ?? [],
  });
  const { data: pedidos } = useQuery({
    queryKey: ["pedidos", barbearia.id, periodo],
    queryFn: async () => (await supabase.from("pedidos").select("id, cliente, status, total, forma_pagamento, created_at")
      .eq("barbearia_id", barbearia.id).gte("created_at", `${periodo.inicio}T00:00:00-03:00`).lte("created_at", `${periodo.fim}T23:59:59-03:00`)
      .order("created_at", { ascending: false }).limit(100)).data ?? [],
  });

  // preferências (cards visíveis e ordem), salvas por usuário
  const padrao: Prefs = { ordem: BLOCOS.map((b) => b.id), ocultos: [] };
  const { data: prefsSalvas } = useQuery({
    queryKey: ["prefs-fin", user?.id, barbearia.id], enabled: !!user,
    queryFn: async () => {
      if (!user) return undefined;
      return (await supabase.from("painel_prefs").select("valor").eq("user_id", user.id).eq("barbearia_id", barbearia.id).eq("chave", "financeiro").maybeSingle()).data?.valor as Prefs | undefined;
    },
  });
  const [prefs, setPrefs] = useState<Prefs>(padrao);
  useEffect(() => {
    if (prefsSalvas) setPrefs({ ordem: [...prefsSalvas.ordem.filter((i) => BLOCOS.some((b) => b.id === i)), ...padrao.ordem.filter((i) => !prefsSalvas.ordem.includes(i))], ocultos: prefsSalvas.ocultos ?? [] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefsSalvas]);
  const salvarPrefs = async (p: Prefs) => {
    setPrefs(p);
    if (!user) return;
    const { error } = await supabase.from("painel_prefs").upsert({ user_id: user.id, barbearia_id: barbearia.id, chave: "financeiro", valor: p as never, updated_at: new Date().toISOString() });
    if (error) toast.error("Não foi possível salvar a preferência.");
    else qc.invalidateQueries({ queryKey: ["prefs-fin"] });
  };
  const [personalizar, setPersonalizar] = useState(false);
  const [novaDespesa, setNovaDespesa] = useState(false);
  const [novoPedido, setNovoPedido] = useState(false);

  const k = rel?.kpis ?? {};
  const ka = ant?.kpis ?? {};
  const fat = Number(k["faturamento_servicos"] ?? 0) + Number(k["faturamento_loja"] ?? 0);
  const fatAnt = Number(ka["faturamento_servicos"] ?? 0) + Number(ka["faturamento_loja"] ?? 0);
  const atend = Number(k["atendimentos"] ?? 0), ped = Number(k["pedidos"] ?? 0);
  const totalDespesas = Number(k["despesas"] ?? 0);

  const categoriasDespesas = despesasPorCategoria(despesas ?? []);
  const visiveis = (aba: string) => prefs.ordem.filter((id) => !prefs.ocultos.includes(id) && BLOCOS.find((b) => b.id === id)?.aba === aba);

  if (rel?.bloqueado) {
    return (
      <>
        <PageHeader titulo="Financeiro" sub="Relatórios do estabelecimento" />
        <div className="rounded-2xl border border-border bg-card p-8 text-center">
          <p className="font-display text-lg font-semibold">Relatórios fazem parte do plano Pro</p>
          <p className="mt-1 text-sm text-muted-foreground">Mude de plano em Assinatura para liberar o Financeiro.</p>
        </div>
      </>
    );
  }

  const vazio = (t = "Sem dados neste período.") => <p className="py-8 text-center text-sm text-muted-foreground">{t}</p>;
  const Caixa = ({ titulo, children, csv }: { titulo: string; children: React.ReactNode; csv?: () => void }) => (
    <section className="min-w-0 border-t border-border pt-5 pb-3">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="font-display text-base font-semibold">{titulo}</h2>
        {csv && <Button size="sm" variant="ghost" onClick={csv}><Download className="mr-1 h-4 w-4" /> CSV</Button>}
      </div>
      {children}
    </section>
  );

  const blocos: Record<IdBloco, () => React.ReactNode> = {
    kpis: () => <IndicadoresDashboard kpis={k} anteriores={ka} dias={diffDias(periodo.inicio, periodo.fim) + 1} dono={rel?.dono ?? false} />,
    evolucao: () => (
      <Caixa titulo="Evolução do faturamento" csv={() => baixarCSV("evolucao.csv", [["Dia", "Serviços (R$)", "Loja (R$)", "Atendimentos"], ...(rel?.serie ?? []).map((s) => [br(s.dia), s.servicos, s.loja, s.atendimentos])])}>
        <GraficoEvolucao serie={rel?.serie ?? []} anterior={ant?.serie ?? []} />
      </Caixa>
    ),
    composicao: () => <Caixa titulo="Origem da receita"><GraficoDistribuicao total={fat} dados={[{ nome: "Serviços", valor: Number(k["faturamento_servicos"] ?? 0) }, { nome: "Loja", valor: Number(k["faturamento_loja"] ?? 0) }]} /></Caixa>,
    resultado: () => rel?.dono ? <Caixa titulo="Receita, despesas e resultado"><GraficoResultado faturamento={fat} despesas={totalDespesas} anterior={{ faturamento: fatAnt, despesas: Number(ka["despesas"] ?? 0) }} /><p className="mt-2 text-xs text-muted-foreground">Resultado = receita − despesas registradas. Não inclui custos não lançados.</p></Caixa> : null,
    resumo_servicos: () => <Caixa titulo="Serviços com maior receita">{rel?.por_servico.length ? <Barras moeda dados={rel.por_servico.slice(0, 5).map((s) => ({ nome: s.nome, valor: Number(s.faturamento) }))} /> : vazio("Nenhum serviço concluído neste período.")}</Caixa>,
    resumo_pagamentos: () => <Caixa titulo="Distribuição de pagamentos"><GraficoDistribuicao total={fat} dados={(rel?.por_pagamento ?? []).map((p) => ({ nome: FORMAS[p.forma] ?? p.forma, valor: Number(p.valor) }))} />{!rel?.por_pagamento.length && <p className="mt-3 text-center text-xs text-muted-foreground">Nenhum pagamento registrado neste período.</p>}</Caixa>,
    despesas: () => rel?.dono ? (
      <Caixa titulo="Despesas do período">
        {categoriasDespesas.length > 0 && <Barras dados={categoriasDespesas} moeda />}
        <div className="mb-3 grid grid-cols-3 gap-3 text-sm">
          <div><p className="text-xs text-muted-foreground">Faturamento</p><p className="font-semibold">{brl(fat)}</p></div>
          <div><p className="text-xs text-muted-foreground">Despesas</p><p className="font-semibold">{brl(totalDespesas)}</p></div>
          <div><p className="text-xs text-muted-foreground">Resultado</p><p className={`font-semibold ${fat - totalDespesas < 0 ? "text-destructive" : ""}`}>{brl(fat - totalDespesas)}</p></div>
        </div>
        <ul className="divide-y divide-border text-sm">
          {(despesas ?? []).map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-2 py-2">
              <span className="min-w-0 truncate">{br(d.data)} · {d.descricao || d.categoria}</span>
              <span className="flex items-center gap-1">{brl(Number(d.valor))}
                <Button size="icon" variant="ghost" aria-label="Excluir despesa" onClick={async () => {
                  await supabase.from("despesas").delete().eq("id", d.id);
                  qc.invalidateQueries({ queryKey: ["despesas"] }); qc.invalidateQueries({ queryKey: ["fin"] });
                }}><Trash2 className="h-4 w-4" /></Button>
              </span>
            </li>
          ))}
        </ul>
        <Button size="sm" variant="outline" className="mt-3 rounded-full" onClick={() => setNovaDespesa(true)}><Plus className="mr-1 h-4 w-4" /> Despesa</Button>
      </Caixa>
    ) : null,
    por_servico: () => (
      <Caixa titulo="Faturamento por serviço" csv={() => baixarCSV("servicos.csv", [["Serviço", "Quantidade", "Faturamento (R$)"], ...(rel?.por_servico ?? []).map((s) => [s.nome, s.quantidade, s.faturamento])])}>
        {!rel?.por_servico.length ? vazio() : <Barras dados={rel.por_servico.map((s) => ({ nome: s.nome, valor: Number(s.faturamento) }))} moeda />}
      </Caixa>
    ),
    mais_vendidos_srv: () => (
      <Caixa titulo="Serviços mais vendidos">
        {!rel?.por_servico.length ? vazio() : <Barras dados={[...rel.por_servico].sort((a, b) => b.quantidade - a.quantidade).map((s) => ({ nome: s.nome, valor: Number(s.quantidade) }))} />}
      </Caixa>
    ),
    mapa: () => <Caixa titulo="Dias e horários mais cheios">{!rel?.mapa_calor.length ? vazio() : <MapaCalor dados={rel.mapa_calor} />}</Caixa>,
    pagamento: () => (
      <Caixa titulo="Faturamento por forma de pagamento" csv={() => baixarCSV("pagamentos.csv", [["Forma", "Quantidade", "Valor (R$)"], ...(rel?.por_pagamento ?? []).map((p) => [FORMAS[p.forma] ?? p.forma, p.quantidade, p.valor])])}>
        {!rel?.por_pagamento.length ? vazio("Marque a forma de pagamento ao concluir atendimentos na Agenda.") : <Barras dados={rel.por_pagamento.map((p) => ({ nome: FORMAS[p.forma] ?? p.forma, valor: Number(p.valor) }))} moeda />}
      </Caixa>
    ),
    cancelamentos: () => (
      <div className="grid grid-cols-3 gap-3">
        <Kpi titulo="Ocupação da agenda" valor={k["ocupacao"] == null ? "—" : `${String(k["ocupacao"]).replace(".", ",")}%`} atual={Number(k["ocupacao"] ?? 0)} anterior={Number(ka["ocupacao"] ?? 0)} />
        <Kpi titulo="Cancelamentos" valor={String(k["cancelamentos"] ?? 0)} atual={Number(k["cancelamentos"] ?? 0)} anterior={Number(ka["cancelamentos"] ?? 0)} inverso />
        <Kpi titulo="Faltas" valor={String(k["faltas"] ?? 0)} atual={Number(k["faltas"] ?? 0)} anterior={Number(ka["faltas"] ?? 0)} inverso />
      </div>
    ),
    loja_kpis: () => {
      const fl = Number(k["faturamento_loja"] ?? 0), fla = Number(ka["faturamento_loja"] ?? 0);
      return (
        <div className="grid grid-cols-3 gap-3">
          <Kpi titulo="Faturamento da loja" valor={brl(fl)} atual={fl} anterior={fla} />
          <Kpi titulo="Pedidos" valor={String(ped)} atual={ped} anterior={Number(ka["pedidos"] ?? 0)} />
          <Kpi titulo="Ticket médio" valor={brl(ped ? fl / ped : 0)} atual={ped ? fl / ped : 0} anterior={Number(ka["pedidos"]) ? fla / Number(ka["pedidos"]) : 0} />
        </div>
      );
    },
    produtos: () => (
      <Caixa titulo="Produtos mais vendidos" csv={() => baixarCSV("produtos.csv", [["Produto", "Quantidade", "Faturamento (R$)"], ...(rel?.loja.mais_vendidos ?? []).map((p) => [p.nome, p.quantidade, p.faturamento])])}>
        {!rel?.loja.mais_vendidos.length ? vazio() : <Barras dados={rel.loja.mais_vendidos.map((p) => ({ nome: p.nome, valor: Number(p.quantidade) }))} />}
      </Caixa>
    ),
    pedidos: () => (
      <Caixa titulo="Pedidos">
        <div className="mb-3 flex flex-wrap gap-2 text-xs">
          {["pendente", "pago", "entregue", "cancelado"].map((s) => (
            <span key={s} className="rounded-full bg-muted px-2.5 py-1 capitalize">{s}: {rel?.loja.pedidos_status[s] ?? 0}</span>
          ))}
        </div>
        {!pedidos?.length ? vazio("Nenhum pedido avulso no período.") : (
          <ul className="divide-y divide-border text-sm">
            {pedidos.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 py-2">
                <span className="min-w-0 truncate">{new Date(p.created_at).toLocaleDateString("pt-BR", { timeZone: fuso })} · {p.cliente || "Balcão"}</span>
                <span className="flex items-center gap-2">
                  <select aria-label="Status do pedido" className="h-8 rounded-md border border-input bg-background px-2 text-xs" value={p.status}
                    onChange={async (e) => { await supabase.from("pedidos").update({ status: e.target.value }).eq("id", p.id); qc.invalidateQueries({ queryKey: ["pedidos"] }); qc.invalidateQueries({ queryKey: ["fin"] }); }}>
                    <option value="pendente">Pendente</option><option value="pago">Pago</option><option value="entregue">Entregue</option><option value="cancelado">Cancelado</option>
                  </select>
                  {brl(Number(p.total))}
                </span>
              </li>
            ))}
          </ul>
        )}
        <Button size="sm" variant="outline" className="mt-3 rounded-full" onClick={() => setNovoPedido(true)}><Plus className="mr-1 h-4 w-4" /> Pedido</Button>
      </Caixa>
    ),
    estoque: () => (
      <Caixa titulo="Estoque baixo">
        {!rel?.loja.estoque_baixo.length ? vazio("Nenhum produto com estoque baixo.") : (
          <ul className="divide-y divide-border text-sm">
            {rel.loja.estoque_baixo.map((p) => (
              <li key={p.nome} className="flex justify-between py-2"><span>{p.nome}</span><span className={p.estoque <= 0 ? "text-destructive" : ""}>{p.estoque} un. (mín. {p.minimo})</span></li>
            ))}
          </ul>
        )}
      </Caixa>
    ),
    destaque: () => {
      const top = rel?.equipe.find((e) => e.atendimentos > 0);
      return top ? (
        <div className="flex items-center gap-4 rounded-2xl border border-brand/40 bg-brand/10 p-5">
          <Trophy className="h-8 w-8 text-brand" />
          <div><p className="text-xs text-muted-foreground">Destaque do período</p><p className="font-display text-lg font-bold">{top.nome}</p>
            <p className="text-sm text-muted-foreground">{brl(Number(top.faturamento))} · {top.atendimentos} atendimentos</p></div>
        </div>
      ) : null;
    },
    ranking: () => (
      <Caixa titulo="Ranking da equipe" csv={() => baixarCSV("equipe.csv", [[cap(tt.profissional), "Atendimentos", "Faturamento (R$)", "Ticket médio (R$)", "Ocupação (%)"], ...(rel?.equipe ?? []).map((e) => [e.nome, e.atendimentos, e.faturamento, e.ticket_medio, e.ocupacao ?? ""])])}>
        {!rel?.equipe.some((e) => e.atendimentos > 0) ? vazio() : (
          <>
            <div className="grid gap-4 md:grid-cols-2">
              <div><p className="mb-1 text-xs text-muted-foreground">Por faturamento</p><Barras dados={rel.equipe.map((e) => ({ nome: e.nome, valor: Number(e.faturamento) }))} moeda /></div>
              <div><p className="mb-1 text-xs text-muted-foreground">Por atendimentos</p><Barras dados={[...rel.equipe].sort((a, b) => b.atendimentos - a.atendimentos).map((e) => ({ nome: e.nome, valor: Number(e.atendimentos) }))} /></div>
            </div>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[480px] text-sm">
                <thead className="text-left text-muted-foreground"><tr><th className="py-2">#</th><th>{cap(tt.profissional)}</th><th>Atend.</th><th>Faturamento</th><th>Ticket</th><th>Ocupação</th></tr></thead>
                <tbody className="divide-y divide-border">
                  {rel.equipe.map((e, i) => (
                    <tr key={e.id}><td className="py-2">{i + 1}º</td><td>{e.nome}</td><td>{e.atendimentos}</td><td>{brl(Number(e.faturamento))}</td><td>{brl(Number(e.ticket_medio))}</td><td>{e.ocupacao == null ? "—" : `${String(e.ocupacao).replace(".", ",")}%`}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Caixa>
    ),
  };

  const aba = (id: string) => (
    <div className="grid grid-cols-1 gap-x-6 gap-y-5 lg:grid-cols-3">
      {isPending ? <div className="col-span-full grid grid-cols-2 gap-3" aria-label="Carregando financeiro">{[0, 1, 2, 3].map((i) => <div key={i} className="h-32 animate-pulse rounded-lg bg-muted motion-reduce:animate-none" />)}</div> : visiveis(id).map((b) => <div key={b} className={b === "evolucao" ? "min-w-0 lg:col-span-2" : ["composicao", "resumo_pagamentos"].includes(b) ? "min-w-0" : ["resultado", "resumo_servicos"].includes(b) ? "min-w-0 lg:col-span-2" : "col-span-full min-w-0"}>{blocos[b]()}</div>)}
      {!isPending && visiveis(id).length === 0 && vazio("Todos os blocos desta aba estão ocultos. Use “Personalizar”.")}
    </div>
  );

  return (
    <>
      <PageHeader
        titulo="Financeiro"
        sub={`${br(periodo.inicio)} a ${br(periodo.fim)} · comparado com ${br(anterior.inicio)} a ${br(anterior.fim)}`}
        acao={<div className="flex gap-2"><Button variant="outline" size="icon" title="Atualizar indicadores" aria-label="Atualizar indicadores" disabled={isFetching} onClick={() => { qc.invalidateQueries({ queryKey: ["fin"] }); qc.invalidateQueries({ queryKey: ["despesas"] }); }}><RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin motion-reduce:animate-none" : ""}`} /></Button><Button variant="outline" onClick={() => setPersonalizar(true)}><Settings2 className="mr-1.5 h-4 w-4" /> Personalizar</Button></div>}
      />
      <div className="mb-5 flex flex-wrap items-end gap-2">
        {[["hoje", "Hoje"], ["7", "7 dias"], ["30", "30 dias"], ["mes", "Mês atual"], ["custom", "Personalizado"]].map(([v, t]) => (
          <Button key={v} size="sm" variant={preset === v ? "default" : "outline"} className="rounded-full" onClick={() => setPreset(v ?? "30")}>{t}</Button>
        ))}
        {preset === "custom" && (
          <>
            <Input aria-label="Data inicial" type="date" className="w-auto" value={custom.inicio} max={custom.fim} onChange={(e) => setCustom((c) => ({ ...c, inicio: e.target.value }))} />
            <Input aria-label="Data final" type="date" className="w-auto" value={custom.fim} min={custom.inicio} onChange={(e) => setCustom((c) => ({ ...c, fim: e.target.value }))} />
          </>
        )}
      </div>
      {isError && <div role="alert" className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm"><span>Não foi possível carregar os indicadores financeiros.</span><Button variant="outline" onClick={() => refetch()}>Tentar novamente</Button></div>}
      <Tabs defaultValue="geral">
        <TabsList className="mb-4 flex w-full overflow-x-auto sm:w-auto">
          <TabsTrigger value="geral">Dashboard</TabsTrigger>
          <TabsTrigger value="barbearia">{cap(tt.estabelecimento)}</TabsTrigger>
          <TabsTrigger value="loja">Loja</TabsTrigger>
          <TabsTrigger value="equipe">Equipe</TabsTrigger>
        </TabsList>
        <TabsContent value="geral">{aba("geral")}</TabsContent>
        <TabsContent value="barbearia">{aba("barbearia")}</TabsContent>
        <TabsContent value="loja">{aba("loja")}</TabsContent>
        <TabsContent value="equipe">{aba("equipe")}</TabsContent>
      </Tabs>

      <Sheet open={personalizar} onOpenChange={setPersonalizar}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader><SheetTitle>Personalizar Financeiro</SheetTitle></SheetHeader>
          <p className="mt-2 text-sm text-muted-foreground">Escolha o que aparece e a ordem. Fica salvo para a sua conta.</p>
          <ul className="mt-4 space-y-2">
            {prefs.ordem.map((id, i) => {
              const b = BLOCOS.find((x) => x.id === id);
              if (!b) return null;
              const oculto = prefs.ocultos.includes(id);
              return (
                <li key={id} className="flex items-center gap-2 rounded-xl border border-border p-2 text-sm">
                  <input type="checkbox" aria-label={`Mostrar ${b.nome}`} checked={!oculto}
                    onChange={() => salvarPrefs({ ...prefs, ocultos: oculto ? prefs.ocultos.filter((x) => x !== id) : [...prefs.ocultos, id] })} />
                  <span className="flex-1">{b.nome} <span className="text-xs text-muted-foreground">· {b.aba === "geral" ? "Visão geral" : b.aba.slice(0, 1).toUpperCase() + b.aba.slice(1)}</span></span>
                  <Button size="icon" variant="ghost" aria-label="Subir" disabled={i === 0} onClick={() => { const o = [...prefs.ordem]; const anterior = o[i - 1]; if (!anterior) return; o[i - 1] = id; o[i] = anterior; salvarPrefs({ ...prefs, ordem: o }); }}><ArrowUp className="h-4 w-4" /></Button>
                  <Button size="icon" variant="ghost" aria-label="Descer" disabled={i === prefs.ordem.length - 1} onClick={() => { const o = [...prefs.ordem]; const proximo = o[i + 1]; if (!proximo) return; o[i + 1] = id; o[i] = proximo; salvarPrefs({ ...prefs, ordem: o }); }}><ArrowDown className="h-4 w-4" /></Button>
                </li>
              );
            })}
          </ul>
          <Button variant="outline" className="mt-4 rounded-full" onClick={() => salvarPrefs(padrao)}>Restaurar padrão</Button>
        </SheetContent>
      </Sheet>

      <FormDialog open={novaDespesa} onOpenChange={setNovaDespesa} titulo="Nova despesa" onSubmit={async (f) => {
        const valor = Number(String(f.get("valor") ?? "").replace(",", "."));
        if (!(valor >= 0)) { toast.error("Valor inválido."); return; }
        const { error } = await supabase.from("despesas").insert({ barbearia_id: barbearia.id, data: String(f.get("data")), descricao: String(f.get("descricao") ?? "").slice(0, 120), categoria: String(f.get("categoria") ?? "Outros"), valor });
        if (error) { toast.error("Não foi possível salvar."); return; }
        setNovaDespesa(false); toast.success("Despesa salva");
        qc.invalidateQueries({ queryKey: ["despesas"] }); qc.invalidateQueries({ queryKey: ["fin"] });
      }}>
        <Campo label="Data"><Input name="data" type="date" defaultValue={hoje} required /></Campo>
        <Campo label="Descrição"><Input name="descricao" maxLength={120} placeholder="Aluguel, produtos, energia…" /></Campo>
        <Campo label="Categoria">
          <select name="categoria" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
            {["Aluguel", "Produtos", "Contas", "Salários", "Marketing", "Outros"].map((c) => <option key={c}>{c}</option>)}
          </select>
        </Campo>
        <Campo label="Valor (R$)"><Input name="valor" inputMode="decimal" required placeholder="0,00" /></Campo>
      </FormDialog>

      <FormDialog open={novoPedido} onOpenChange={setNovoPedido} titulo="Novo pedido da loja" onSubmit={async (f) => {
        const prod = produtos.find((p) => p.id === f.get("produto"));
        const qtd = Math.max(1, Number(f.get("quantidade") ?? 1));
        if (!prod) { toast.error("Escolha um produto."); return; }
        const { error } = await supabase.rpc("registrar_venda_produto", { _barbearia_id: barbearia.id, _produto_id: prod.id, _quantidade: qtd, _barbeiro_id: (String(f.get("vendedor") || "") || null) as string, _cliente: String(f.get("cliente") ?? ""), _status: String(f.get("status") ?? "pago"), _forma: String(f.get("forma") || "") });
        if (error) { toast.error(error.message || "Não foi possível salvar."); return; }
        setNovoPedido(false); toast.success("Pedido salvo");
        qc.invalidateQueries({ queryKey: ["pedidos"] }); qc.invalidateQueries({ queryKey: ["fin"] }); void recarregar();
      }}>
        <Campo label="Cliente (opcional)"><Input name="cliente" /></Campo>
        <Campo label="Profissional que vendeu">
          <select name="vendedor" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
            <option value="">Nenhum</option>{barbeiros.map((b) => <option key={b.id} value={b.id}>{b.nome}</option>)}
          </select>
        </Campo>
        <Campo label="Produto">
          <select name="produto" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" required>
            {produtos.map((p) => <option key={p.id} value={p.id}>{p.nome} · {brl(p.preco)} · {p.estoque} un.</option>)}
          </select>
        </Campo>
        <div className="grid grid-cols-3 gap-3">
          <Campo label="Qtd."><Input name="quantidade" type="number" min={1} defaultValue={1} /></Campo>
          <Campo label="Status">
            <select name="status" className="h-10 w-full rounded-md border border-input bg-background px-2 text-sm" defaultValue="pago">
              <option value="pendente">Pendente</option><option value="pago">Pago</option><option value="entregue">Entregue</option>
            </select>
          </Campo>
          <Campo label="Pagamento">
            <select name="forma" className="h-10 w-full rounded-md border border-input bg-background px-2 text-sm">
              <option value="">—</option>{Object.entries(FORMAS).filter(([v]) => v !== "nao_informado").map(([v, t]) => <option key={v} value={v}>{t}</option>)}
            </select>
          </Campo>
        </div>
      </FormDialog>
    </>
  );
}

function Kpi({ titulo, valor, atual, anterior, inverso }: { titulo: string; valor: string; atual: number; anterior: number; inverso?: boolean }) {
  const var_ = anterior ? ((atual - anterior) / anterior) * 100 : atual ? null : 0;
  const bom = var_ != null && (inverso ? var_ <= 0 : var_ >= 0);
  return (
    <div className="min-w-0 rounded-lg border border-border bg-card p-4">
      <p className="text-xs text-muted-foreground">{titulo}</p>
      <p className="mt-1 font-display text-xl font-bold">{valor}</p>
      <p className={`mt-1 text-xs ${var_ == null ? "text-muted-foreground" : bom ? "text-success" : "text-destructive"}`}>
        {var_ == null ? "Novo no período" : `${var_ >= 0 ? "+" : ""}${var_.toFixed(1).replace(".", ",")}% vs. anterior`}
      </p>
    </div>
  );
}

function Barras({ dados, moeda }: { dados: { nome: string; valor: number }[]; moeda?: boolean }) {
  return (
    <div style={{ height: Math.max(120, dados.length * 36) }}>
      <ResponsiveContainer>
        <BarChart data={dados} layout="vertical" margin={{ left: 8, right: 16 }}>
          <XAxis type="number" fontSize={11} hide />
          <YAxis type="category" dataKey="nome" fontSize={11} width={110} />
          <Tooltip contentStyle={{ background: "var(--popover)", borderColor: "var(--border)", borderRadius: 8, color: "var(--popover-foreground)" }} formatter={(v: number) => (moeda ? brl(v) : v)} />
          <Bar dataKey="valor" fill="var(--chart-2)" radius={[0, 6, 6, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function MapaCalor({ dados }: { dados: { dia_semana: number; hora: number; quantidade: number }[] }) {
  const horas = [...new Set(dados.map((d) => d.hora))].sort((a, b) => a - b);
  const h0 = Math.min(...horas), h1 = Math.max(...horas);
  const faixa = Array.from({ length: h1 - h0 + 1 }, (_, i) => h0 + i);
  const max = Math.max(...dados.map((d) => d.quantidade), 1);
  const q = (d: number, h: number) => dados.find((x) => x.dia_semana === d && x.hora === h)?.quantidade ?? 0;
  return (
    <div className="overflow-x-auto">
      <table className="text-xs">
        <thead><tr><th /> {faixa.map((h) => <th key={h} className="px-1 font-normal text-muted-foreground">{h}h</th>)}</tr></thead>
        <tbody>
          {DIAS.map((nome, d) => (
            <tr key={nome}>
              <td className="pr-2 text-muted-foreground">{nome}</td>
              {faixa.map((h) => {
                const v = q(d, h);
                return <td key={h} className="p-0.5"><div title={`${nome} ${h}h: ${v}`} className="h-7 w-7 rounded" style={{ background: v ? `color-mix(in oklch, var(--brand, var(--primary)) ${20 + (80 * v) / max}%, transparent)` : "var(--muted)" }} /></td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
