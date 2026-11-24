import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Download, MessageCircle, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/painel/page-header";
import { Campo, ConfirmDialog, FormDialog } from "@/components/painel/form-dialog";
import { Automacoes } from "@/components/painel/clientes/automacoes";
import { Fidelidade } from "@/components/painel/clientes/fidelidade";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { formatarTelefone, telefoneCanonico, telefoneValido, ERRO_TELEFONE } from "@/lib/telefone";
import { brl, FUSO_PADRAO, type Cliente } from "@/lib/tipos";
import { useTenant, useTermos } from "@/lib/tenant";
import { cap } from "@/lib/segmentos";

export const Route = createFileRoute("/painel/clientes")({
  head: () => ({
    meta: [
      { title: "Clientes — Barbrix" },
      { name: "description", content: "Clientes por recência, métricas de retorno e mensagens automáticas." },
      { property: "og:title", content: "Clientes — Barbrix" },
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

  const fmtData = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { timeZone: fuso }) : "—");
  const lista = useMemo(() => {
    const q = busca.toLowerCase().trim();
    const dig = busca.replace(/\D/g, "");
    return clientes
      .map((c) => ({ c, m: metricas?.get(c.id) }))
      .filter(({ c }) => !q || c.nome.toLowerCase().includes(q) || (dig !== "" && c.whatsapp.includes(telefoneCanonico(busca).slice(-8) || dig)))
      .filter(({ m }) => fStatus === "todos" || (m?.status_recencia ?? "sem_visitas") === fStatus)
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

  return (
    <>
      <PageHeader
        titulo="Clientes"
        sub={`${clientes.length} clientes cadastrados`}
        acao={
          <Button className="rounded-full" onClick={() => { setEditando(null); setAberto(true); }}>
            <Plus className="mr-1.5 h-4 w-4" /> Novo cliente
          </Button>
        }
      />
      <Tabs defaultValue="lista">
        <TabsList className="mb-5">
          <TabsTrigger value="lista">Clientes</TabsTrigger>
          <TabsTrigger value="automacoes">Mensagens automáticas</TabsTrigger>
          <TabsTrigger value="fidelidade">Fidelidade</TabsTrigger>
        </TabsList>
        <TabsContent value="lista" className="space-y-5">
          <div className="flex flex-wrap items-end gap-3">
            <Campo label="De"><Input type="date" value={periodo.inicio} max={periodo.fim} onChange={(e) => setPeriodo((p) => ({ ...p, inicio: e.target.value }))} /></Campo>
            <Campo label="Até"><Input type="date" value={periodo.fim} min={periodo.inicio} onChange={(e) => setPeriodo((p) => ({ ...p, fim: e.target.value }))} /></Campo>
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            {[
              ["Novos x recorrentes", `${resumo?.["novos"] ?? 0} / ${resumo?.["recorrentes"] ?? 0}`],
              ["Retorno 30/60/90 dias", `${pct(resumo?.["retorno_30"])} · ${pct(resumo?.["retorno_60"])} · ${pct(resumo?.["retorno_90"])}`],
              ["Em risco", String(resumo?.["em_risco"] ?? 0)],
              ["Inativos", String(resumo?.["inativos"] ?? 0)],
              ["Valor médio por cliente", brl(Number(resumo?.["valor_medio_cliente"] ?? 0))],
              ["Taxa de falta", pct(resumo?.["taxa_falta"])],
            ].map(([t, v]) => (
              <div key={t} className="rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-soft)]">
                <p className="text-xs text-muted-foreground">{t}</p>
                <p className="mt-1 font-display text-lg font-bold">{v}</p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome ou WhatsApp..." className="w-full sm:max-w-xs" />
            <select aria-label="Status" className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={fStatus} onChange={(e) => setFStatus(e.target.value)}>
              <option value="todos">Todos os status</option>
              {Object.entries(ROTULO).map(([k, v]) => <option key={k} value={k}>{v.t}</option>)}
            </select>
            <select aria-label={cap(tt.profissional)} className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={fBarbeiro} onChange={(e) => setFBarbeiro(e.target.value)}>
              <option value="todos">Todos os profissionais</option>
              {barbeiros.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
            </select>
            <select aria-label="Ordenar" className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={ordem} onChange={(e) => setOrdem(e.target.value as typeof ordem)}>
              <option value="ultima">Última visita</option>
              <option value="gasto">Total gasto</option>
              <option value="nome">Nome</option>
            </select>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={fPeriodo} onChange={(e) => setFPeriodo(e.target.checked)} /> Só quem veio no período
            </label>
            <Button variant="outline" className="rounded-full" onClick={exportarCSV}><Download className="mr-1.5 h-4 w-4" /> CSV</Button>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-[var(--shadow-soft)]">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-muted/60 text-left text-muted-foreground">
                <tr>
                  <th className="px-5 py-3 font-medium">Cliente</th>
                  <th className="px-5 py-3 font-medium">Última visita</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="hidden px-5 py-3 font-medium md:table-cell">Visitas</th>
                  <th className="px-5 py-3 text-right font-medium">Total gasto</th>
                  <th />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {lista.map(({ c, m }) => {
                  const st = ROTULO[m?.status_recencia ?? "sem_visitas"]!;
                  return (
                    <tr key={c.id} className="cursor-pointer hover:bg-muted/30" onClick={() => setFicha(c)}>
                      <td className="px-5 py-4">
                        <p className="font-medium">{c.nome}</p>
                        <p className="text-xs text-muted-foreground">{formatarTelefone(c.whatsapp)}{c.optout ? " · não recebe mensagens" : ""}</p>
                      </td>
                      <td className="px-5 py-4">
                        {m?.ultima_visita ? (<><p>{fmtData(m.ultima_visita)}</p><p className="text-xs text-muted-foreground">há {m.dias_sem_vir} dias</p></>) : <span className="text-muted-foreground">Sem visitas</span>}
                      </td>
                      <td className="px-5 py-4"><span className={`rounded-full px-2.5 py-1 text-xs ${st.c}`}>{st.t}</span></td>
                      <td className="hidden px-5 py-4 md:table-cell">{m?.visitas ?? 0}</td>
                      <td className="px-5 py-4 text-right">{brl(m?.gasto ?? 0)}</td>
                      <td className="px-3 py-4" onClick={(e) => e.stopPropagation()}>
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

          <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-border bg-card p-4 text-sm">
            <p className="w-full text-muted-foreground">Limites de recência (dias desde a última visita concluída)</p>
            <Campo label="Ativo até"><Input type="number" min={1} value={limites.a} onChange={(e) => setLimites((l) => ({ ...l, a: Number(e.target.value) || 1 }))} /></Campo>
            <Campo label="Em risco até"><Input type="number" min={2} value={limites.r} onChange={(e) => setLimites((l) => ({ ...l, r: Number(e.target.value) || 2 }))} /></Campo>
            <Button variant="outline" className="rounded-full" onClick={async () => {
              if (limites.r <= limites.a) { toast.error("“Em risco até” precisa ser maior que “Ativo até”."); return; }
              try {
                await salvarBarbearia({ recencia_ativo_dias: limites.a, recencia_risco_dias: limites.r } as never);
                await refetch();
                toast.success("Limites salvos");
              } catch { toast.error("Não foi possível salvar."); }
            }}>Salvar limites</Button>
          </div>
        </TabsContent>
        <TabsContent value="automacoes">
          <Automacoes barbeariaId={barbearia.id} fuso={fuso} />
        </TabsContent>
        <TabsContent value="fidelidade"><Fidelidade /></TabsContent>
      </Tabs>

      <Sheet open={!!ficha} onOpenChange={(v) => !v && setFicha(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader><SheetTitle>{ficha?.nome}</SheetTitle></SheetHeader>
          {ficha && (
            <div className="mt-4 space-y-4 text-sm">
              <p className="text-muted-foreground">{formatarTelefone(ficha.whatsapp)}</p>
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
                  ["Aniversário", ficha.aniversario ? ficha.aniversario.split("-").reverse().slice(0, 2).join("/") : "—"],
                  ["Mensagens automáticas", ficha.optout ? "Não recebe (PARAR)" : ficha.consentimento_em ? "Recebe" : "Sem consentimento"],
                ].map(([t, v]) => (
                  <div key={t} className="rounded-xl border border-border p-3">
                    <p className="text-xs text-muted-foreground">{t}</p>
                    <p className="mt-0.5 font-medium">{v}</p>
                  </div>
                ))}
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
          try {
            await salvarCliente({
              id: editando?.id,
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
          toast.success(editando ? "Cliente atualizado" : "Cliente cadastrado");
        }}
      >
        <Campo label="Nome"><Input name="nome" defaultValue={editando?.nome} required /></Campo>
        <Campo label="WhatsApp"><Input name="whatsapp" defaultValue={formatarTelefone(editando?.whatsapp)} placeholder="(85) 99999-0000" /></Campo>
        <Campo label="Aniversário"><Input name="aniversario" type="date" defaultValue={editando?.aniversario ?? ""} /></Campo>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="optout" defaultChecked={editando?.optout ?? false} /> Não enviar mensagens automáticas
        </label>
      </FormDialog>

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
    </>
  );
}
