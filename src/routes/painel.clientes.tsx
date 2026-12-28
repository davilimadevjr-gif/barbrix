import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { BellRing, Cake, Download, Gift, MessageCircle, Pencil, Plus, Send, Settings2, SlidersHorizontal, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/painel/page-header";
import { Campo, ConfirmDialog, FormDialog } from "@/components/painel/form-dialog";
import { Automacoes } from "@/components/painel/clientes/automacoes";
import { DialogLembrete, LembretesProgramados } from "@/components/painel/clientes/lembretes-programados";
import { AbaAniversariantes } from "@/components/painel/aba-aniversariantes";
import { useAniversariantes } from "@/components/painel/aniversariantes";
import { Fidelidade } from "@/components/painel/clientes/fidelidade";
import { FidelidadeCliente } from "@/components/painel/clientes/fidelidade-cliente";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { formatarTelefone, telefoneCanonico, telefoneValido, ERRO_TELEFONE } from "@/lib/telefone";
import { brl, FUSO_PADRAO, type Cliente } from "@/lib/tipos";
import { useTenant, useTermos } from "@/lib/tenant";
import { cap } from "@/lib/segmentos";
import { ORIGEM_ANIVERSARIO } from "@/lib/aniversario";
import { FotosCtx, useFotosClientes } from "@/lib/foto-cliente";
import { useContext } from "react";

const ABAS = ["lista", "aniversariantes", "automacoes", "fidelidade"] as const;
type Aba = (typeof ABAS)[number];

export const Route = createFileRoute("/painel/clientes")({
  validateSearch: (s: Record<string, unknown>): { aba?: Aba } =>
    ABAS.includes(s["aba"] as Aba) ? { aba: s["aba"] as Aba } : {},
  head: () => ({
    meta: [
      { title: "Clientes — Marrqá" },
      { name: "description", content: "Clientes por recência, métricas de retorno e mensagens automáticas." },
      { property: "og:title", content: "Clientes — Marrqá" },
      { property: "og:description", content: "Recência, métricas e automações dos clientes do estabelecimento." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Clientes,
});

type Metrica = {
  cliente_id: string; visitas: number; ultima_visita: string | null; dias_sem_vir: number | null; status_recencia: string;
  gasto: number; ticket_medio: number; intervalo_medio_dias: number | null; barbeiro_preferido: string | null;
  servico_preferido: string | null; proxima_visita: string | null; faltas: number; cancelamentos: number; barbeiros: string[];
};
const ROTULO: Record<string, { t: string; c: string }> = {
  ativo: { t: "Ativo", c: "bg-success/15 text-foreground" },
  em_risco: { t: "Em risco", c: "bg-warning/20 text-foreground" },
  inativo: { t: "Inativo", c: "bg-destructive/10 text-destructive" },
  sem_visitas: { t: "Sem visitas", c: "bg-muted text-muted-foreground" },
};

function hojeNo(fuso: string) {
  return new Date().toLocaleDateString("en-CA", { timeZone: fuso });
}
function somarDias(iso: string, d: number) {
  const x = new Date(`${iso}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + d); return x.toISOString().slice(0, 10);
}

function Clientes() {
  const { barbearia, barbeiros, clientes, salvarCliente, removerCliente, salvarBarbearia } = useTenant();
  const tt = useTermos();
  const fuso = barbearia.fuso ?? FUSO_PADRAO;
  const b = barbearia as typeof barbearia & { recencia_ativo_dias?: number; recencia_risco_dias?: number };
  const hoje = hojeNo(fuso);
  const [periodo, setPeriodo] = useState({ inicio: somarDias(hoje, -29), fim: hoje });
  const [busca, setBusca] = useState("");
  const [fStatus, setFStatus] = useState("todos");
  const [fBarbeiro, setFBarbeiro] = useState("todos");
  const [fPeriodo, setFPeriodo] = useState(false);
  const [ordem, setOrdem] = useState<"ultima" | "gasto" | "nome">("ultima");
  const [editando, setEditando] = useState<Cliente | null>(null);
  const [aberto, setAberto] = useState(false);
  const [excluir, setExcluir] = useState<Cliente | null>(null);
  const [ficha, setFicha] = useState<Cliente | null>(null);
  const [lembretePara, setLembretePara] = useState<Cliente | null>(null);
  const abaUrl = Route.useSearch().aba;
  const { data: anivHoje } = useAniversariantes("hoje");
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  const [configAberta, setConfigAberta] = useState(false);
  const [limites, setLimites] = useState({ a: b.recencia_ativo_dias ?? 30, r: b.recencia_risco_dias ?? 60 });

  const { data: metricas, refetch } = useQuery({
    queryKey: ["clientes_metricas", barbearia.id, clientes.length],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("clientes_metricas", { _barbearia_id: barbearia.id });
      if (error) throw error;
      return new Map((data as unknown as Metrica[]).map((m) => [m.cliente_id, m]));
    },
  });
  const { data: resumo } = useQuery({
    queryKey: ["clientes_resumo", barbearia.id, periodo],
    queryFn: async () => (await supabase.rpc("clientes_resumo", { _barbearia_id: barbearia.id, _inicio: periodo.inicio, _fim: periodo.fim })).data as Record<string, number | null> | null,
  });

  const { data: historico } = useQuery({
    queryKey: ["cliente_historico", ficha?.id], enabled: !!ficha,
    queryFn: async () => {
      const { data } = await supabase.from("agendamentos").select("id, inicio, total, status, servicos(nome), barbeiros(nome)")
        .eq("barbearia_id", barbearia.id).eq("cliente_whatsapp", ficha!.whatsapp).order("inicio", { ascending: false }).limit(8);
      return (data ?? []).map((x) => ({ id: x.id, inicio: x.inicio, total: x.total, status: x.status,
        servico: (x.servicos as { nome: string } | null)?.nome ?? null, barbeiro: (x.barbeiros as { nome: string } | null)?.nome ?? null }));
    },
  });
  const contagem = useMemo(() => {
    const r: Record<string, number> = { todos: clientes.length, aniversario: 0 };
    for (const c of clientes) {
      const k = metricas?.get(c.id)?.status_recencia ?? "sem_visitas"; r[k] = (r[k] ?? 0) + 1;
      if (c.aniversario && c.aniversario.slice(5, 7) === hoje.slice(5, 7)) r["aniversario"]!++;
    }
    return r;
  }, [clientes, metricas, hoje]);
  const anivSemana = (a: string | null | undefined) => {
    if (!a) return false;
    for (let i = 0; i < 7; i++) if (somarDias(hoje, i).slice(5) === a.slice(5)) return true;
    return false;
  };
  const fmtData = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { timeZone: fuso }) : "—");
  const lista = useMemo(() => {
    const q = busca.toLowerCase().trim();
    const dig = busca.replace(/\D/g, "");
    return clientes
      .map((c) => ({ c, m: metricas?.get(c.id) }))
      .filter(({ c }) => !q || c.nome.toLowerCase().includes(q) || (c.tags ?? []).some((t) => t.toLowerCase().includes(q)) || (dig !== "" && c.whatsapp.includes(telefoneCanonico(busca).slice(-8) || dig)))
      .filter(({ c, m }) => fStatus === "todos" || (fStatus === "aniversario" ? !!c.aniversario && c.aniversario.slice(5, 7) === hoje.slice(5, 7) : (m?.status_recencia ?? "sem_visitas") === fStatus))
      .filter(({ m }) => fBarbeiro === "todos" || (m?.barbeiros ?? []).includes(fBarbeiro))
      .filter(({ m }) => {
        if (!fPeriodo) return true;
        if (!m?.ultima_visita) return false;
        const d = new Date(m.ultima_visita).toLocaleDateString("en-CA", { timeZone: fuso });
        return d >= periodo.inicio && d <= periodo.fim;
      })
      .sort((x, y) =>
        ordem === "nome" ? x.c.nome.localeCompare(y.c.nome)
        : ordem === "gasto" ? (y.m?.gasto ?? 0) - (x.m?.gasto ?? 0)
        : (y.m?.ultima_visita ?? "").localeCompare(x.m?.ultima_visita ?? ""));
  }, [clientes, metricas, busca, fStatus, fBarbeiro, fPeriodo, periodo, ordem, fuso]);

  const exportarCSV = () => {
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const linhas = [["Nome", "WhatsApp", "Status", "Última visita", "Dias sem vir", "Visitas", "Total gasto (R$)", "Ticket médio (R$)", "Faltas", "Cancelamentos", "Aniversário"]];
    for (const { c, m } of lista)
      linhas.push([c.nome, formatarTelefone(c.whatsapp), ROTULO[m?.status_recencia ?? "sem_visitas"]!.t, fmtData(m?.ultima_visita ?? null),
        String(m?.dias_sem_vir ?? ""), String(m?.visitas ?? 0), String(m?.gasto ?? 0).replace(".", ","), String(m?.ticket_medio ?? 0).replace(".", ","),
        String(m?.faltas ?? 0), String(m?.cancelamentos ?? 0), c.aniversario ? c.aniversario.split("-").reverse().join("/") : ""]);
    const blob = new Blob(["\ufeff" + linhas.map((l) => l.map(esc).join(";")).join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = `clientes-${hoje}.csv`; a.click();
  };

  const pct = (v: number | null | undefined) => (v == null ? "—" : `${String(v).replace(".", ",")}%`);
  const m = ficha ? metricas?.get(ficha.id) : undefined;
  const fotos = useFotosClientes(clientes.map((c) => c.foto));
  const removerFoto = async (c: Cliente) => {
    try {
      if (c.foto) await supabase.storage.from("clientes-fotos").remove([c.foto]);
      await salvarCliente({ ...c, foto: null });
      setFicha({ ...c, foto: null });
      toast.success("Foto removida");
    } catch { toast.error("Não foi possível remover a foto."); }
  };
  const fotoPublica = barbearia.foto_cliente_publica !== false;

  return (
    <FotosCtx.Provider value={fotos}>
      <PageHeader
        titulo="Clientes"
        sub={`${clientes.length} clientes cadastrados`}
        acao={
          <Button className="rounded-full" onClick={() => { setEditando(null); setAberto(true); }}>
            <Plus className="mr-1.5 h-4 w-4" /> Novo cliente
          </Button>
        }
      />
      <Tabs key={abaUrl ?? "lista"} defaultValue={abaUrl ?? "lista"}>
        <TabsList className="mb-5 grid h-auto w-full grid-cols-4 sm:inline-flex sm:w-auto">
          <TabsTrigger value="lista" className="gap-1.5 text-xs sm:text-sm"><Users className="hidden h-4 w-4 sm:block" /> Clientes</TabsTrigger>
          <TabsTrigger value="aniversariantes" className="relative gap-1.5 text-xs sm:text-sm"><Cake className="hidden h-4 w-4 sm:block" /> <span className="sm:hidden">Aniver.</span><span className="hidden sm:inline">Aniversariantes</span>{(anivHoje?.lista.length ?? 0) > 0 && <span className="ml-1 rounded-full bg-destructive px-1.5 text-[10px] font-semibold text-destructive-foreground">{anivHoje!.lista.length}</span>}</TabsTrigger>
          <TabsTrigger value="automacoes" className="gap-1.5 text-xs sm:text-sm"><Send className="hidden h-4 w-4 sm:block" /> <span className="sm:hidden">Mensagens</span><span className="hidden sm:inline">Mensagens automáticas</span></TabsTrigger>
          <TabsTrigger value="fidelidade" className="gap-1.5 text-xs sm:text-sm"><Gift className="hidden h-4 w-4 sm:block" /> Fidelidade</TabsTrigger>
        </TabsList>
        <TabsContent value="lista" className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap items-end gap-3">
              <Campo label="De"><Input type="date" value={periodo.inicio} max={periodo.fim} onChange={(e) => setPeriodo((p) => ({ ...p, inicio: e.target.value }))} /></Campo>
              <Campo label="Até"><Input type="date" value={periodo.fim} min={periodo.inicio} onChange={(e) => setPeriodo((p) => ({ ...p, fim: e.target.value }))} /></Campo>
            </div>
            <Button variant="ghost" size="sm" className="rounded-full" onClick={() => setConfigAberta(true)}><Settings2 className="mr-1.5 h-4 w-4" /> Limites de recência</Button>
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            {([
              ["Novos x recorrentes", `${resumo?.["novos"] ?? 0} / ${resumo?.["recorrentes"] ?? 0}`, null],
              ["Retorno 30/60/90 dias", `${pct(resumo?.["retorno_30"])} · ${pct(resumo?.["retorno_60"])} · ${pct(resumo?.["retorno_90"])}`, null],
              ["Em risco", String(resumo?.["em_risco"] ?? 0), "em_risco"],
              ["Inativos", String(resumo?.["inativos"] ?? 0), "inativo"],
              ["Valor médio por cliente", brl(Number(resumo?.["valor_medio_cliente"] ?? 0)), null],
              ["Taxa de falta", pct(resumo?.["taxa_falta"]), null],
            ] as const).map(([t, v, f]) => {
              const corpo = (<><p className="text-xs text-muted-foreground">{t}</p><p className="mt-1 font-display text-lg font-bold">{v}</p>{f && <p className="mt-1 text-[11px] text-brand">Ver clientes →</p>}</>);
              return f ? (
                <button key={t} type="button" onClick={() => setFStatus(f)} className={`rounded-2xl border bg-card p-4 text-left shadow-[var(--shadow-soft)] transition hover:border-brand ${fStatus === f ? "border-brand" : "border-border"}`}>{corpo}</button>
              ) : <div key={t} className="rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-soft)]">{corpo}</div>;
            })}
          </div>

          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
            {[["todos", "Todos"], ["ativo", "Ativos"], ["em_risco", "Em risco"], ["inativo", "Inativos"], ["sem_visitas", "Sem visitas"], ["aniversario", "Aniversariantes do mês"]].map(([k, t]) => (
              <button key={k} type="button" onClick={() => setFStatus(k!)} className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition ${fStatus === k ? "border-foreground bg-foreground text-background" : "border-border bg-card hover:bg-muted"}`}>
                {k === "aniversario" && <Cake className="mr-1 inline h-3.5 w-3.5" />}{t} <span className="opacity-60">{contagem[k!] ?? 0}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome, WhatsApp ou etiqueta..." className="w-full sm:max-w-xs" />
            <Button variant="outline" size="icon" className="shrink-0 rounded-full md:hidden" aria-label="Filtros" onClick={() => setFiltrosAbertos(true)}><SlidersHorizontal className="h-4 w-4" /></Button>
            <div className="hidden flex-wrap items-center gap-3 md:flex">
              <select aria-label={cap(tt.profissional)} className="h-11 w-full rounded-lg border border-input bg-card px-3.5 text-sm sm:w-auto" value={fBarbeiro} onChange={(e) => setFBarbeiro(e.target.value)}>
              <option value="todos">Todos os profissionais</option>
              {barbeiros.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
            </select>
            <select aria-label="Ordenar" className="h-11 w-full rounded-lg border border-input bg-card px-3.5 text-sm sm:w-auto" value={ordem} onChange={(e) => setOrdem(e.target.value as typeof ordem)}>
              <option value="ultima">Ordenar: última visita</option>
              <option value="gasto">Ordenar: total gasto</option>
              <option value="nome">Ordenar: nome</option>
            </select>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={fPeriodo} onChange={(e) => setFPeriodo(e.target.checked)} /> Só quem veio no período
            </label>
              <Button variant="outline" className="rounded-full" onClick={exportarCSV}><Download className="mr-1.5 h-4 w-4" /> CSV</Button>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">{lista.length} {lista.length === 1 ? "cliente" : "clientes"}</p>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <input type="checkbox" checked={fotoPublica} onChange={async (e) => { const v = e.target.checked; try { await salvarBarbearia({ foto_cliente_publica: v }); toast.success(v ? "Clientes podem enviar foto pela página" : "A página não pede mais foto"); } catch { toast.error("Não foi possível salvar."); } }} />
              Permitir que clientes enviem foto de perfil
            </label>
          </div>

          <ul className="space-y-2 md:hidden">
            {lista.map(({ c, m }) => {
              const st = ROTULO[m?.status_recencia ?? "sem_visitas"]!;
              return (
                <li key={c.id} className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3 shadow-[var(--shadow-soft)]" onClick={() => setFicha(c)}>
                  <Avatar nome={c.nome} foto={c.foto} />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1 truncate font-medium">{c.nome}{anivSemana(c.aniversario) && <Cake className="h-3.5 w-3.5 text-brand" aria-label="Aniversário esta semana" />}</p>
                    <p className="truncate text-xs text-muted-foreground">{m?.ultima_visita ? `há ${m.dias_sem_vir} dias` : "Sem visitas"} · {brl(m?.gasto ?? 0)}</p>
                    <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] ${st.c}`}>{st.t}</span>
                  </div>
                  <div className="flex shrink-0 gap-1" onClick={(e) => e.stopPropagation()}>
                    <Button size="icon" variant="ghost" aria-label={`Mensagem para ${c.nome}`} asChild>
                      <a href={`https://wa.me/${telefoneCanonico(c.whatsapp)}`} target="_blank" rel="noopener noreferrer"><MessageCircle className="h-4 w-4" /></a>
                    </Button>
                    <Button size="icon" variant="ghost" aria-label={`Editar ${c.nome}`} onClick={() => { setEditando(c); setAberto(true); }}><Pencil className="h-4 w-4" /></Button>
                  </div>
                </li>
              );
            })}
            {lista.length === 0 && <li className="rounded-2xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">Nenhum cliente encontrado.</li>}
          </ul>

          <div className="hidden overflow-x-auto rounded-2xl border border-border bg-card shadow-[var(--shadow-soft)] md:block">
            <table className="w-full text-sm">
              <thead className="bg-muted/60 text-left text-muted-foreground">
                <tr>
                  <th className="px-5 py-3 font-medium">Cliente</th>
                  <th className="px-5 py-3 font-medium">Última visita</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Visitas</th>
                  <th className="px-5 py-3 text-right font-medium">Total gasto</th>
                  <th />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {lista.map(({ c, m }) => {
                  const st = ROTULO[m?.status_recencia ?? "sem_visitas"]!;
                  return (
                    <tr key={c.id} className="cursor-pointer hover:bg-muted/30" onClick={() => setFicha(c)}>
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <Avatar nome={c.nome} foto={c.foto} />
                          <div>
                            <p className="flex items-center gap-1 font-medium">{c.nome}{anivSemana(c.aniversario) && <Cake className="h-3.5 w-3.5 text-brand" aria-label="Aniversário esta semana" />}</p>
                            <p className="text-xs text-muted-foreground">{formatarTelefone(c.whatsapp)}{c.optout ? " · não recebe mensagens" : ""}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3">
                        {m?.ultima_visita ? (<><p>{fmtData(m.ultima_visita)}</p><p className="text-xs text-muted-foreground">há {m.dias_sem_vir} dias</p></>) : <span className="text-muted-foreground">Sem visitas</span>}
                      </td>
                      <td className="px-5 py-3"><span className={`rounded-full px-2.5 py-1 text-xs ${st.c}`}>{st.t}</span></td>
                      <td className="px-5 py-3">{m?.visitas ?? 0}</td>
                      <td className="px-5 py-3 text-right">{brl(m?.gasto ?? 0)}</td>
                      <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                        <div className="flex justify-end gap-1">
                          <Button size="icon" variant="ghost" aria-label={`Mensagem para ${c.nome}`} asChild>
                            <a href={`https://wa.me/${telefoneCanonico(c.whatsapp)}`} target="_blank" rel="noopener noreferrer"><MessageCircle className="h-4 w-4" /></a>
                          </Button>
                          <Button size="icon" variant="ghost" aria-label={`Editar ${c.nome}`} onClick={() => { setEditando(c); setAberto(true); }}><Pencil className="h-4 w-4" /></Button>
                          <Button size="icon" variant="ghost" aria-label={`Excluir ${c.nome}`} onClick={() => setExcluir(c)}><Trash2 className="h-4 w-4" /></Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {lista.length === 0 && (
                  <tr><td colSpan={6} className="px-5 py-10 text-center text-muted-foreground">Nenhum cliente encontrado.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </TabsContent>
        <TabsContent value="automacoes">
          <div className="space-y-6">
            <LembretesProgramados barbeariaId={barbearia.id} fuso={fuso} clientes={clientes} />
            <Automacoes barbeariaId={barbearia.id} fuso={fuso} />
          </div>
        </TabsContent>
        <TabsContent value="aniversariantes"><AbaAniversariantes onAbrir={setFicha} /></TabsContent>
        <TabsContent value="fidelidade"><Fidelidade /></TabsContent>
      </Tabs>

      <Sheet open={filtrosAbertos} onOpenChange={setFiltrosAbertos}>
        <SheetContent side="bottom" className="rounded-t-2xl">
          <SheetHeader><SheetTitle>Filtros</SheetTitle></SheetHeader>
          <div className="mt-4 space-y-3">
            <select aria-label={cap(tt.profissional)} className="h-11 w-full rounded-lg border border-input bg-card px-3.5 text-sm sm:w-auto" value={fBarbeiro} onChange={(e) => setFBarbeiro(e.target.value)}>
              <option value="todos">Todos os profissionais</option>
              {barbeiros.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
            </select>
            <select aria-label="Ordenar" className="h-11 w-full rounded-lg border border-input bg-card px-3.5 text-sm sm:w-auto" value={ordem} onChange={(e) => setOrdem(e.target.value as typeof ordem)}>
              <option value="ultima">Ordenar: última visita</option>
              <option value="gasto">Ordenar: total gasto</option>
              <option value="nome">Ordenar: nome</option>
            </select>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={fPeriodo} onChange={(e) => setFPeriodo(e.target.checked)} /> Só quem veio no período
            </label>
            <Button variant="outline" className="w-full rounded-full" onClick={exportarCSV}><Download className="mr-1.5 h-4 w-4" /> Exportar CSV</Button>
            <Button className="w-full rounded-full" onClick={() => setFiltrosAbertos(false)}>Ver {lista.length} clientes</Button>
          </div>
        </SheetContent>
      </Sheet>

      <Sheet open={configAberta} onOpenChange={setConfigAberta}>
        <SheetContent className="w-full sm:max-w-sm">
          <SheetHeader><SheetTitle>Limites de recência</SheetTitle></SheetHeader>
          <div className="mt-4 space-y-3 text-sm">
            <p className="text-muted-foreground">Dias desde a última visita concluída para definir o status do cliente.</p>
            <Campo label="Ativo até (dias)"><Input type="number" min={1} value={limites.a} onChange={(e) => setLimites((l) => ({ ...l, a: Number(e.target.value) || 1 }))} /></Campo>
            <Campo label="Em risco até (dias)"><Input type="number" min={2} value={limites.r} onChange={(e) => setLimites((l) => ({ ...l, r: Number(e.target.value) || 2 }))} /></Campo>
            <p className="text-xs text-muted-foreground">Acima disso, o cliente é considerado inativo.</p>
            <Button className="w-full rounded-full" onClick={async () => {
              if (limites.r <= limites.a) { toast.error("“Em risco até” precisa ser maior que “Ativo até”."); return; }
              try {
                await salvarBarbearia({ recencia_ativo_dias: limites.a, recencia_risco_dias: limites.r } as never);
                await refetch();
                toast.success("Limites salvos"); setConfigAberta(false);
              } catch { toast.error("Não foi possível salvar."); }
            }}>Salvar limites</Button>
          </div>
        </SheetContent>
      </Sheet>

      <Sheet open={!!ficha} onOpenChange={(v) => !v && setFicha(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader><SheetTitle>{ficha?.nome}</SheetTitle></SheetHeader>
          {ficha && (
            <div className="mt-4 space-y-4 text-sm">
              <div className="flex items-center gap-3">
                <Avatar nome={ficha.nome} foto={ficha.foto} grande />
                {ficha.foto && <Button variant="ghost" size="sm" className="ml-auto text-destructive" onClick={() => removerFoto(ficha)}>Remover foto</Button>}
                <div className="min-w-0">
                  <p className="text-muted-foreground">{formatarTelefone(ficha.whatsapp)}</p>
                  <span className={`mt-1 inline-block rounded-full px-2.5 py-0.5 text-xs ${ROTULO[m?.status_recencia ?? "sem_visitas"]!.c}`}>{ROTULO[m?.status_recencia ?? "sem_visitas"]!.t}</span>
                </div>
              </div>
              {(!!ficha.tags?.length || ficha.bloqueado_online) && (
                <div className="flex flex-wrap gap-1.5">
                  {ficha.bloqueado_online && <span className="rounded-full bg-destructive/10 px-2.5 py-0.5 text-xs text-destructive">Bloqueado na reserva online</span>}
                  {ficha.tags?.map((t) => <span key={t} className="rounded-full border border-border px-2.5 py-0.5 text-xs">{t}</span>)}
                </div>
              )}
              {ficha.observacoes && (
                <div className="rounded-xl border border-border p-3">
                  <p className="text-xs text-muted-foreground">Observações internas</p>
                  <p className="mt-0.5 whitespace-pre-wrap">{ficha.observacoes}</p>
                </div>
              )}
              <div className="grid grid-cols-3 gap-2">
                <Button variant="outline" size="sm" className="rounded-full" asChild><a href={`https://wa.me/${telefoneCanonico(ficha.whatsapp)}`} target="_blank" rel="noopener noreferrer"><MessageCircle className="mr-1 h-4 w-4" /> WhatsApp</a></Button>
                <Button variant="outline" size="sm" className="rounded-full" asChild><Link to="/painel/agenda">Agendar</Link></Button>
                <Button variant="outline" size="sm" className="rounded-full" onClick={() => { setEditando(ficha); setAberto(true); }}><Pencil className="mr-1 h-4 w-4" /> Editar</Button>
              </div>
              <Button variant="outline" size="sm" className="w-full rounded-full" onClick={() => setLembretePara(ficha)}><BellRing className="mr-1 h-4 w-4" /> Programar lembrete no WhatsApp</Button>
              <div className="grid grid-cols-2 gap-3">
                {[
                  ["Visitas", String(m?.visitas ?? 0)],
                  ["Total gasto", brl(m?.gasto ?? 0)],
                  ["Ticket médio", brl(m?.ticket_medio ?? 0)],
                  ["Intervalo médio", m?.intervalo_medio_dias != null ? `${String(m.intervalo_medio_dias).replace(".", ",")} dias` : "—"],
                  ["Profissional preferido", m?.barbeiro_preferido ?? "—"],
                  ["Serviço preferido", m?.servico_preferido ?? "—"],
                  ["Próxima visita", m?.proxima_visita ? new Date(m.proxima_visita).toLocaleString("pt-BR", { timeZone: fuso, dateStyle: "short", timeStyle: "short" }) : "—"],
                  ["Última visita", m?.ultima_visita ? `${fmtData(m.ultima_visita)} (há ${m.dias_sem_vir} dias)` : "Sem visitas"],
                  ["Faltas", String(m?.faltas ?? 0)],
                  ["Cancelamentos", String(m?.cancelamentos ?? 0)],
                  ["Aniversário", ficha.aniversario ? `${ficha.aniversario.split("-").reverse().slice(0, 2).join("/")}${ficha.aniversario_origem ? ` · ${ORIGEM_ANIVERSARIO[ficha.aniversario_origem] ?? ""}` : ""}` : "—"],
                  ["Mensagens automáticas", ficha.optout ? "Não recebe (PARAR)" : ficha.consentimento_em ? "Recebe" : "Sem consentimento"],
                ].map(([t, v]) => (
                  <div key={t} className="rounded-xl border border-border p-3">
                    <p className="text-xs text-muted-foreground">{t}</p>
                    <p className="mt-0.5 font-medium">{v}</p>
                  </div>
                ))}
              </div>
              <FidelidadeCliente clienteId={ficha.id} whatsapp={ficha.whatsapp} />
              <div>
                <p className="mb-2 font-medium">Últimas visitas</p>
                <ul className="space-y-2 border-l border-border pl-4">
                  {(historico ?? []).map((h) => (
                    <li key={h.id} className="relative">
                      <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-brand" />
                      <p className="font-medium">{h.servico ?? "Atendimento"} · {brl(Number(h.total))}</p>
                      <p className="text-xs text-muted-foreground">{fmtData(h.inicio)}{h.barbeiro ? ` · ${h.barbeiro}` : ""} · {h.status}</p>
                    </li>
                  ))}
                  {historico && !historico.length && <li className="text-xs text-muted-foreground">Nenhum atendimento ainda.</li>}
                </ul>
              </div>
              <p className="text-xs text-muted-foreground">O total gasto soma serviços e produtos dos atendimentos concluídos.</p>
            </div>
          )}
        </SheetContent>
      </Sheet>

      <FormDialog
        open={aberto}
        onOpenChange={setAberto}
        titulo={editando ? "Editar cliente" : "Novo cliente"}
        onSubmit={async (f) => {
          const zap = String(f.get("whatsapp") ?? "");
          if (zap.trim() && !telefoneValido(zap)) { toast.error(ERRO_TELEFONE); return; }
          const aniv = String(f.get("aniversario") ?? "");
          const tags = [...new Set(String(f.get("tags") ?? "").split(",").map((t) => t.trim().slice(0, 30)).filter(Boolean))].slice(0, 20);
          const observacoes = String(f.get("observacoes") ?? "").trim();
          const bloqueado_online = f.get("bloqueado_online") === "on";
          try {
            await salvarCliente({
              id: editando?.id,
              tags,
              observacoes,
              bloqueado_online,
              nome: String(f.get("nome") ?? "").trim() || "Sem nome",
              whatsapp: zap.trim() ? telefoneCanonico(zap) : "",
              visitas: editando?.visitas ?? 0,
              ultimo_corte: editando?.ultimo_corte ?? "—",
              gasto_total: editando?.gasto_total ?? 0,
              aniversario: aniv || null,
              optout: f.get("optout") === "on",
            } as never);
          } catch (e) {
            const code = (e as { code?: string }).code;
            toast.error(code === "23505" ? "Já existe um cliente com esse telefone." : (e as Error).message || "Não foi possível salvar.");
            return;
          }
          setAberto(false);
          setFicha((atual) => (atual && atual.id === editando?.id ? { ...atual, tags, observacoes, bloqueado_online } : atual));
          toast.success(editando ? "Cliente atualizado" : "Cliente cadastrado");
        }}
      >
        <Campo label="Nome"><Input name="nome" defaultValue={editando?.nome} required /></Campo>
        <Campo label="WhatsApp"><Input name="whatsapp" defaultValue={formatarTelefone(editando?.whatsapp)} placeholder="(85) 99999-0000" /></Campo>
        <Campo label="Aniversário"><Input name="aniversario" type="date" defaultValue={editando?.aniversario ?? ""} /></Campo>
        <Campo label="Etiquetas (separadas por vírgula)"><Input name="tags" defaultValue={editando?.tags?.join(", ")} placeholder="VIP, barba, indicação" /></Campo>
        <Campo label="Observações internas (o cliente não vê)"><Textarea name="observacoes" defaultValue={editando?.observacoes} maxLength={4000} /></Campo>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="bloqueado_online" defaultChecked={editando?.bloqueado_online ?? false} /> Bloquear reserva pelo site e pelo atendente
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="optout" defaultChecked={editando?.optout ?? false} /> Não enviar mensagens automáticas
        </label>
      </FormDialog>

<DialogLembrete aberto={!!lembretePara} aoFechar={() => setLembretePara(null)} barbeariaId={barbearia.id} fuso={fuso} clientes={clientes} cliente={lembretePara} />

            <ConfirmDialog
        open={!!excluir}
        onOpenChange={(v) => !v && setExcluir(null)}
        titulo="Excluir cliente?"
        descricao={`O histórico de ${excluir?.nome} será removido da base.`}
        onConfirm={() => {
          if (excluir) removerCliente(excluir.id);
          setExcluir(null);
          toast.success("Cliente excluído");
        }}
      />
    </FotosCtx.Provider>
  );
}

const CORES = ["bg-brand/15 text-brand", "bg-success/15 text-foreground", "bg-warning/20 text-foreground", "bg-muted text-foreground", "bg-destructive/10 text-destructive"];
function Avatar({ nome, grande, foto }: { nome: string; grande?: boolean; foto?: string | null | undefined }) {
  const url = useContext(FotosCtx).get(foto ?? "");
  if (url) return <img src={url} alt={nome} className={`shrink-0 rounded-full object-cover ${grande ? "h-12 w-12" : "h-9 w-9"}`} />;
  const i = [...nome].reduce((s, ch) => s + ch.charCodeAt(0), 0) % CORES.length;
  return <span className={`flex shrink-0 items-center justify-center rounded-full font-semibold ${CORES[i]} ${grande ? "h-12 w-12 text-lg" : "h-9 w-9 text-sm"}`}>{nome.trim().charAt(0).toUpperCase() || "?"}</span>;
}
