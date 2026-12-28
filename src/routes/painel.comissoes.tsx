import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { BadgePercent, CheckCircle2, Download } from "lucide-react";
import { Bar, CartesianGrid, ComposedChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ConfirmDialog } from "@/components/painel/form-dialog";
import { ComissaoPorServico } from "@/components/painel/comissoes/por-servico";
import { ATALHOS, montarSerie, periodoDoAtalho, type Atalho, type PontoSerie } from "@/lib/comissoes-periodo";
import { toast } from "sonner";
import { PageHeader } from "@/components/painel/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { brl, dataBR, hojeISO } from "@/lib/tipos";
import { useTenant, useTermos } from "@/lib/tenant";
import { cap } from "@/lib/segmentos";

export const Route = createFileRoute("/painel/comissoes")({
  head: () => ({
    meta: [
      { title: "Comissões dos profissionais — Marrqá" },
      { name: "description", content: "Defina o percentual de cada profissional e acompanhe comissões a pagar e pagas." },
      { property: "og:title", content: "Comissões dos profissionais — Marrqá" },
      { property: "og:description", content: "Percentual individual, cálculo automático e histórico de comissões." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Comissoes,
});

type Linha = { id: string; nome: string; percentual_atual: number; atendimentos: number; gerado: number; comissao: number; pagas: number; a_pagar: number; barbearia: number };
type Hist = { id: string; inicio: string; barbeiro: string; servico: string; valor: number; percentual: number; comissao: number; barbearia: number; paga_em: string | null };
type Pagamento = { id: string; created_at: string; barbeiro: string; inicio: string; fim: string; valor: number; quantidade: number };
type Rel = { bloqueado?: boolean; dono: boolean; resumo: Record<string, number>; por_barbeiro: Linha[]; historico: Hist[]; serie?: PontoSerie[]; pagamentos?: Pagamento[] } | null;

function Comissoes() {
  const { barbearia, barbeiros } = useTenant();
  const tt = useTermos();
  const qc = useQueryClient();
  const hoje = hojeISO(barbearia.fuso);
  const [atalho, setAtalho] = useState<Atalho>("mes");
  const [pInicio, setPInicio] = useState(`${hoje.slice(0, 8)}01`);
  const [pFim, setPFim] = useState(hoje);
  const { inicio, fim } = atalho === "personalizado" ? { inicio: pInicio, fim: pFim } : periodoDoAtalho(atalho, hoje);
  const setInicio = setPInicio, setFim = setPFim;
  const [filtro, setFiltro] = useState<string>("todos");
  const chave = ["comissoes", barbearia.id, inicio, fim, filtro];
  const { data: rel, isPending } = useQuery({
    queryKey: chave,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("comissoes_relatorio", { _barbearia_id: barbearia.id, _inicio: inicio, _fim: fim, ...(filtro !== "todos" ? { _barbeiro_id: filtro } : {}) });
      if (error) throw error;
      return data as unknown as Rel;
    },
  });
  const recarregar = () => qc.invalidateQueries({ queryKey: ["comissoes", barbearia.id] });

  if (!isPending && rel?.bloqueado) {
    return (<><PageHeader titulo="Comissões" sub="Comissões dos profissionais" />
      <div className="rounded-2xl border border-border bg-card p-8 text-center">
        <BadgePercent className="mx-auto h-9 w-9 text-brand" />
        <p className="mt-3 font-display text-lg font-semibold">Comissão automática faz parte da assinatura Marrqá</p>
        <p className="mt-1 text-sm text-muted-foreground">Faça upgrade em Assinatura para definir o percentual de cada {tt.profissional}.</p>
      </div></>);
  }
  if (!isPending && rel === null) return <p className="py-10 text-center text-sm text-muted-foreground">Você não tem acesso às comissões deste estabelecimento.</p>;

  const r = rel?.resumo ?? {};
  const dono = rel?.dono ?? false;
  const individual = !dono || filtro !== "todos";
  const nomeIndividual = dono ? barbeiros.find((b) => b.id === filtro)?.nome : rel?.por_barbeiro[0]?.nome;
  const serie = montarSerie(rel?.serie ?? [], inicio, fim);
  const porSemana = (Date.parse(fim) - Date.parse(inicio)) / 864e5 + 1 > 62;

  const exportar = () => {
    const linhas = [["Data", cap(tt.profissional), "Serviço", "Valor cobrado", "%", "Comissão", "Estabelecimento", "Paga em"],
      ...(rel?.historico ?? []).map((h) => [new Date(h.inicio).toLocaleDateString("pt-BR", { timeZone: barbearia.fuso }), h.barbeiro, h.servico, h.valor, h.percentual, h.comissao, h.barbearia, h.paga_em ? new Date(h.paga_em).toLocaleDateString("pt-BR") : ""])];
    const csv = linhas.map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";")).join("\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = `comissoes_${inicio}_${fim}.csv`; a.click();
  };

  return (
    <>
      <PageHeader titulo={dono ? "Comissões dos profissionais" : "Meus ganhos"} sub={dono ? "Quanto cada profissional tem a receber, calculado sozinho." : "Seu faturamento, sua comissão e o que falta receber."}
        acao={<Button variant="outline" className="rounded-full" onClick={exportar}><Download className="mr-1.5 h-4 w-4" /> Exportar CSV</Button>} />

      <div className="mb-5 space-y-3 rounded-2xl border border-border bg-card p-4">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Período">
          {ATALHOS.map((a) => (
            <button key={a.valor} type="button" aria-pressed={atalho === a.valor}
              onClick={() => { if (a.valor === "personalizado") { setPInicio(inicio); setPFim(fim); } setAtalho(a.valor); }}
              className={`rounded-full border px-3 py-1.5 text-sm ${atalho === a.valor ? "border-brand bg-brand-soft font-medium text-foreground" : "border-border text-muted-foreground hover:bg-muted"}`}>{a.nome}</button>
          ))}
        </div>
        <div className="flex flex-wrap items-end gap-3">
          {atalho === "personalizado" ? (<>
            <label className="text-xs text-muted-foreground">De<Input type="date" value={inicio} max={fim} onChange={(e) => e.target.value && setInicio(e.target.value)} className="mt-1 w-40" /></label>
            <label className="text-xs text-muted-foreground">Até<Input type="date" value={fim} min={inicio} onChange={(e) => e.target.value && setFim(e.target.value)} className="mt-1 w-40" /></label>
          </>) : <p className="text-sm text-muted-foreground">{inicio === fim ? dataBR(inicio) : `${dataBR(inicio)} a ${dataBR(fim)}`}</p>}
          {dono && (
            <label className="text-xs text-muted-foreground">{cap(tt.profissional)}
              <select value={filtro} onChange={(e) => setFiltro(e.target.value)} className="mt-1 block h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground">
                <option value="todos">Todos</option>
                {barbeiros.map((b) => <option key={b.id} value={b.id}>{b.nome}</option>)}
              </select>
            </label>
          )}
        </div>
      </div>

      {individual && nomeIndividual && dono && <p className="mb-3 text-sm text-muted-foreground">Painel individual de <span className="font-medium text-foreground">{nomeIndividual}</span></p>}
      <div className="mb-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Kpi t="Faturamento em serviços" v={r["gerado"]} />
        <Kpi t={individual ? "Comissão" : "Comissões da equipe"} v={r["comissoes"]} />
        <Kpi t={dono ? "A pagar" : "A receber"} v={r["a_pagar"]} destaque />
      </div>
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Kpi t={dono ? "Já pagas" : "Já recebido"} v={r["pagas"]} pequeno />
        <div className="rounded-2xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Atendimentos pagos</p><p className="mt-1 font-display text-lg font-semibold">{Number(r["atendimentos"] ?? 0)}</p></div>
        {dono && <Kpi t="Ficou para o estabelecimento" v={r["barbearia"]} pequeno />}
      </div>

      {inicio !== fim && (
        <div className="mb-6 rounded-2xl border border-border bg-card p-4">
          <p className="mb-3 text-sm font-medium">Evolução no período <span className="font-normal text-muted-foreground">({porSemana ? "por semana" : "por dia"})</span></p>
          <div className="h-56" role="img" aria-label="Faturamento e comissão ao longo do período">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={serie} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 4" />
                <XAxis dataKey="dia" tickFormatter={(v) => `${String(v).slice(8, 10)}/${String(v).slice(5, 7)}`} axisLine={false} tickLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} minTickGap={16} />
                <YAxis width={44} tickFormatter={(v) => new Intl.NumberFormat("pt-BR", { notation: "compact" }).format(Number(v))} axisLine={false} tickLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} />
                <Tooltip labelFormatter={(v) => dataBR(String(v))} formatter={(v: number) => brl(v)} contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--popover-foreground)", fontSize: 12 }} />
                <Bar dataKey="gerado" name="Faturamento" fill="var(--chart-2)" fillOpacity={0.35} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                <Bar dataKey="comissao" name="Comissão" fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <Tabs defaultValue="equipe">
        <TabsList className="max-w-full justify-start overflow-x-auto"><TabsTrigger value="equipe">{dono ? "Equipe e percentuais" : "Resumo"}</TabsTrigger>{dono && <TabsTrigger value="servicos">Por serviço</TabsTrigger>}<TabsTrigger value="historico">Atendimentos</TabsTrigger><TabsTrigger value="pagamentos">Pagamentos</TabsTrigger></TabsList>
        <TabsContent value="equipe" className="mt-4 space-y-3">
          {(rel?.por_barbeiro ?? []).length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">Nenhum profissional cadastrado.</p>}
          {(rel?.por_barbeiro ?? []).map((b) => <CartaoBarbeiro key={b.id} b={b} dono={dono} inicio={inicio} fim={fim} barbeariaId={barbearia.id} aoMudar={recarregar} />)}
          <p className="text-xs text-muted-foreground">A comissão é calculada sobre o valor cobrado pelo serviço (sem produtos) quando o atendimento é concluído e tem forma de pagamento. Mudar o percentual vale só para os próximos atendimentos.</p>
        </TabsContent>
        {dono && <TabsContent value="servicos" className="mt-4"><ComissaoPorServico /></TabsContent>}
        <TabsContent value="historico" className="mt-4">
          <Historico itens={rel?.historico ?? []} fuso={barbearia.fuso ?? "America/Fortaleza"} />
        </TabsContent>
        <TabsContent value="pagamentos" className="mt-4">
          <Pagamentos itens={rel?.pagamentos ?? []} fuso={barbearia.fuso ?? "America/Fortaleza"} dono={dono} />
        </TabsContent>
      </Tabs>
    </>
  );
}

function Kpi({ t, v, destaque, pequeno }: { t: string; v: number | undefined; destaque?: boolean; pequeno?: boolean }) {
  return <div className={`min-w-0 rounded-2xl border p-4 ${destaque ? "border-brand bg-brand-soft" : "border-border bg-card"}`}>
    <p className="text-xs text-muted-foreground">{t}</p><p className={`mt-1 truncate font-display font-semibold ${pequeno ? "text-lg" : "text-2xl"}`}>{brl(Number(v ?? 0))}</p></div>;
}

function Pagamentos({ itens, fuso, dono }: { itens: Pagamento[]; fuso: string; dono: boolean }) {
  if (itens.length === 0) return <p className="py-8 text-center text-sm text-muted-foreground">{dono ? "Nenhum pagamento registrado ainda. Use “Marcar como pago” na aba da equipe." : "Nenhum pagamento registrado ainda."}</p>;
  return (
    <ul className="divide-y divide-border rounded-2xl border border-border bg-card text-sm">
      {itens.map((p) => (
        <li key={p.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3">
          <div className="min-w-0">
            <p className="truncate font-medium">{dono ? p.barbeiro : "Pagamento recebido"}</p>
            <p className="text-xs text-muted-foreground">Pago em {new Date(p.created_at).toLocaleDateString("pt-BR", { timeZone: fuso })} · {p.quantidade} {p.quantidade === 1 ? "atendimento" : "atendimentos"} de {dataBR(p.inicio)} a {dataBR(p.fim)}</p>
          </div>
          <p className="shrink-0 font-display font-semibold tabular-nums">{brl(Number(p.valor))}</p>
        </li>
      ))}
    </ul>
  );
}

function CartaoBarbeiro({ b, dono, inicio, fim, barbeariaId, aoMudar }: { b: Linha; dono: boolean; inicio: string; fim: string; barbeariaId: string; aoMudar: () => void }) {
  const tt = useTermos();
  const [pct, setPct] = useState(String(Number(b.percentual_atual)));
  const [salvando, setSalvando] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const mudou = Number(pct.replace(",", ".")) !== Number(b.percentual_atual);
  const exemplo = useMemo(() => (40 * Number(pct.replace(",", ".") || 0)) / 100, [pct]);
  const salvar = async () => {
    setSalvando(true);
    const { data, error } = await supabase.rpc("definir_comissao_barbeiro", { _barbeiro_id: b.id, _percentual: Number(pct.replace(",", ".")) });
    setSalvando(false);
    const res = data as { ok: boolean; erro?: string } | null;
    if (error || !res?.ok) { toast.error(error?.message.includes("Pro") ? error.message : res?.erro ?? "Não foi possível salvar."); return; }
    toast.success(`Comissão de ${b.nome} atualizada para ${pct}%`); aoMudar();
  };
  const pagar = async () => {
    const { data, error } = await supabase.rpc("pagar_comissoes", { _barbearia_id: barbeariaId, _barbeiro_id: b.id, _inicio: inicio, _fim: fim });
    const res = data as { ok: boolean; erro?: string; valor?: number } | null;
    if (error || !res?.ok) { toast.error(res?.erro ?? "Não foi possível registrar."); return; }
    setConfirmar(false);
    toast.success(`Pagamento de ${brl(Number(res.valor ?? 0))} registrado para ${b.nome}`); aoMudar();
  };
  return (
    <div className="grid gap-4 rounded-2xl border border-border bg-card p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start 2xl:grid-cols-[minmax(12rem,1fr)_minmax(0,2fr)_auto] 2xl:items-center">
      <div>
        <p className="font-medium">{b.nome}</p>
        {dono ? (
          <div className="mt-2 flex items-center gap-2">
            <div className="relative w-24"><Input inputMode="decimal" aria-label={`Percentual de ${b.nome}`} value={pct} onChange={(e) => setPct(e.target.value)} className="pr-7" /><span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">%</span></div>
            {mudou && <Button size="sm" className="rounded-full" disabled={salvando} onClick={salvar}>Salvar</Button>}
          </div>
        ) : <p className="mt-1 text-sm text-muted-foreground">Seu percentual: {Number(b.percentual_atual)}%</p>}
        <p className="mt-1 text-xs text-muted-foreground">{tt.exemploServico} de R$ 40 → {brl(exemplo)} para o {tt.profissional}</p>
      </div>
      <div className="order-last grid grid-cols-2 gap-2 text-sm sm:col-span-2 md:grid-cols-5 2xl:order-none 2xl:col-span-1">
        <Mini t="Atendimentos" v={String(b.atendimentos)} />
        <Mini t="Faturamento" v={brl(Number(b.gerado))} />
        <Mini t="Comissão" v={brl(Number(b.comissao))} />
        <Mini t="Já pago" v={brl(Number(b.pagas))} />
        <Mini t="A pagar" v={brl(Number(b.a_pagar))} />
      </div>
      {dono && <Button variant="outline" className="w-full rounded-full sm:w-auto" disabled={Number(b.a_pagar) <= 0} onClick={() => setConfirmar(true)}><CheckCircle2 className="mr-1.5 h-4 w-4" /> Marcar como pago</Button>}
      <ConfirmDialog open={confirmar} onOpenChange={setConfirmar} titulo={`Registrar pagamento a ${b.nome}?`}
        descricao={`${brl(Number(b.a_pagar))} em comissões de ${dataBR(inicio)} a ${dataBR(fim)} serão marcados como pagos. Isso não pode ser desfeito pelo painel.`} onConfirm={pagar} />
    </div>
  );
}

function Mini({ t, v }: { t: string; v: string }) {
  return <div className="min-w-0 rounded-xl bg-muted/60 px-3 py-2"><p className="truncate text-[11px] text-muted-foreground">{t}</p><p className="truncate font-medium tabular-nums">{v}</p></div>;
}

function Historico({ itens, fuso }: { itens: Hist[]; fuso: string }) {
  const tt = useTermos();
  if (itens.length === 0) return <p className="py-8 text-center text-sm text-muted-foreground">Nenhum atendimento concluído e pago no período.</p>;
  return (
    <div className="overflow-x-auto rounded-2xl border border-border bg-card">
      <table className="w-full min-w-[720px] text-sm">
        <thead className="text-left text-xs text-muted-foreground"><tr className="border-b border-border">
          {["Data", cap(tt.profissional), "Serviço", "Cobrado", "%", "Comissão", "Estabelecimento", "Situação"].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
        <tbody>{itens.map((h) => (
          <tr key={h.id} className="border-b border-border/60 last:border-0">
            <td className="px-4 py-3">{new Date(h.inicio).toLocaleDateString("pt-BR", { timeZone: fuso })}</td>
            <td className="px-4 py-3">{h.barbeiro}</td><td className="px-4 py-3">{h.servico}</td>
            <td className="px-4 py-3">{brl(Number(h.valor))}</td><td className="px-4 py-3">{Number(h.percentual)}%</td>
            <td className="px-4 py-3 font-medium">{brl(Number(h.comissao))}</td><td className="px-4 py-3">{brl(Number(h.barbearia))}</td>
            <td className="px-4 py-3">{h.paga_em ? <span className="rounded-full bg-muted px-2 py-0.5 text-xs">Paga</span> : <span className="rounded-full bg-brand-soft px-2 py-0.5 text-xs">A pagar</span>}</td>
          </tr>))}</tbody>
      </table>
    </div>
  );
}
