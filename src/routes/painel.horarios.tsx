import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { CalendarOff, Coffee, Copy, Plus, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { dividirPausa, formatarDuracao, minutos, minutosDia, MODELOS, pausaSugerida, sobrepoe, type Semana } from "@/lib/expediente";
import { toast } from "sonner";
import { PageHeader } from "@/components/painel/page-header";
import { Campo, FormDialog } from "@/components/painel/form-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useTenant, useTermos } from "@/lib/tenant";
import { cap } from "@/lib/segmentos";
import {
  DIAS_SEMANA,
  dataBR,
  hojeISO,
  isoParaLocal,
  localParaISO,
  somarDias,
  type Horario,
} from "@/lib/tipos";

export const Route = createFileRoute("/painel/horarios")({
  head: () => ({
    meta: [
      { title: "Horários de atendimento — Marrqá" },
      {
        name: "description",
        content: "Expediente por profissional com pausas, folgas, passo da grade, antecedência e prazo de cancelamento.",
      },
      { property: "og:title", content: "Horários de atendimento — Marrqá" },
      { property: "og:description", content: "Configure a disponibilidade do seu negócio." },
    ],
  }),
  component: Horarios,
});

const hm = (t: string) => t.slice(0, 5);
const selectCls = "h-11 w-full rounded-md border border-input bg-transparent px-3 text-sm";

function Horarios() {
  return (
    <>
      <PageHeader
        titulo="Horários de atendimento"
        sub="O que estiver aqui é exatamente o que o cliente vê na hora de agendar."
      />
      <div className="space-y-10">
        <Configuracoes />
        <ExpedienteBarbeiros />
        <Folgas />
        <ExpedientePadrao />
      </div>
    </>
  );
}

function Configuracoes() {
  const { barbearia, salvarBarbearia } = useTenant();
  return (
    <section className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]">
      <h2 className="font-display text-lg font-semibold">Regras da agenda</h2>
      <form
        className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          try {
            await salvarBarbearia({
              passo_grade: Number(f.get("passo")),
              antecedencia_min: Math.max(0, Number(f.get("min"))),
              antecedencia_max_dias: Math.min(365, Math.max(1, Number(f.get("max")))),
              prazo_cancelamento_min: Math.max(0, Math.round(Number(f.get("prazo")) * 60)),
            });
            toast.success("Regras salvas");
          } catch {
            toast.error("Não foi possível salvar. Confira os valores.");
          }
        }}
      >
        <Campo label="Passo da grade">
          <select name="passo" defaultValue={barbearia.passo_grade ?? 30} className={selectCls}>
            <option value={15}>A cada 15 min</option>
            <option value={30}>A cada 30 min</option>
          </select>
        </Campo>
        <Campo label="Antecedência mínima (min)">
          <Input name="min" type="number" min="0" step="5" defaultValue={barbearia.antecedencia_min ?? 30} />
        </Campo>
        <Campo label="Antecedência máxima (dias)">
          <Input name="max" type="number" min="1" max="365" defaultValue={barbearia.antecedencia_max_dias ?? 60} />
        </Campo>
        <Campo label="Cliente cancela até (horas antes)">
          <Input
            name="prazo"
            type="number"
            min="0"
            step="0.5"
            defaultValue={(barbearia.prazo_cancelamento_min ?? 120) / 60}
          />
        </Campo>
        <div className="sm:col-span-2 lg:col-span-4">
          <Button type="submit" className="min-h-11 rounded-full">
            Salvar regras
          </Button>
        </div>
      </form>
    </section>
  );
}

function ExpedienteBarbeiros() {
  const { barbeiros, barbeiroHorarios, horarios, salvarBarbeiroHorario, removerBarbeiroHorario } = useTenant();
  const [sel, setSel] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [editando, setEditando] = useState<string | null>(null);
  const [novoDia, setNovoDia] = useState<number | null>(null);
  const [copiarDe, setCopiarDe] = useState<number | null>(null);
  const [destinos, setDestinos] = useState<number[]>([]);
  const atual = sel ?? barbeiros[0]?.id ?? null;
  const doBarbeiro = barbeiroHorarios.filter((h) => h.barbeiro_id === atual);
  const doDia = (d: number) => doBarbeiro.filter((h) => h.dia_semana === d).sort((x, y) => x.inicio.localeCompare(y.inicio));
  const semanaMin = DIAS_SEMANA.reduce((t, _n, d) => t + minutosDia(doDia(d)), 0);
  const diasTrab = DIAS_SEMANA.filter((_n, d) => doDia(d).length > 0).length;

  const rodar = async (f: () => Promise<unknown>, ok: string) => {
    if (ocupado) return;
    setOcupado(true);
    try { await f(); toast.success(ok); } catch { toast.error("Não foi possível salvar"); } finally { setOcupado(false); }
  };
  /** Substitui os dias informados pelos intervalos dados. */
  const aplicar = async (semana: Semana, dias: number[]) => {
    if (!atual) return;
    for (const d of dias) {
      for (const h of doDia(d)) await removerBarbeiroHorario(h.id);
      for (const i of semana[d] ?? []) await salvarBarbeiroHorario({ barbeiro_id: atual, dia_semana: d, inicio: i.inicio, fim: i.fim });
    }
  };
  const todos = DIAS_SEMANA.map((_n, d) => d);
  const doPadrao = (): Semana => {
    const s: Semana = {};
    for (const h of horarios) if (h.ativo) (s[h.dia_semana] ??= []).push({ inicio: hm(h.inicio), fim: hm(h.fim) });
    return s;
  };
  const deProfissional = (id: string): Semana => {
    const s: Semana = {};
    for (const h of barbeiroHorarios) if (h.barbeiro_id === id) (s[h.dia_semana] ??= []).push({ inicio: hm(h.inicio), fim: hm(h.fim) });
    return s;
  };
  const confirmarSubstituir = () => doBarbeiro.length === 0 || confirm("Isso substitui o expediente atual deste profissional. Continuar?");

  return (
    <section>
      <h2 className="font-display text-lg font-semibold">Expediente por profissional</h2>
      <p className="text-sm text-muted-foreground">Defina os dias e horários de cada um. Use "Pausa" para criar o intervalo de almoço.</p>
      {barbeiros.length === 0 ? (
        <p className="mt-4 rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          Cadastre um profissional em “Equipe” para configurar o expediente.
        </p>
      ) : (
        <>
          <div className="-mx-1 mt-4 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
            {barbeiros.map((b) => {
              const vazio = !barbeiroHorarios.some((h) => h.barbeiro_id === b.id);
              return (
                <button key={b.id} type="button" onClick={() => { setSel(b.id); setEditando(null); setNovoDia(null); }}
                  className={`flex min-h-11 shrink-0 items-center gap-2 rounded-full border py-1 pl-1 pr-3.5 text-sm ${atual === b.id ? "border-brand bg-brand-soft text-foreground" : "border-border text-muted-foreground"}`}>
                  {b.foto ? <img src={b.foto} alt="" className="h-8 w-8 rounded-full object-cover" /> : <span className="grid h-8 w-8 place-items-center rounded-full bg-muted font-medium">{b.nome.slice(0, 1).toUpperCase()}</span>}
                  {b.nome}
                  {vazio && <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-[11px] text-destructive">sem expediente</span>}
                </button>
              );
            })}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-[repeat(2,minmax(0,1fr))_auto]">
            <div className="rounded-2xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Horas por semana</p><p className="font-display text-2xl font-semibold">{formatarDuracao(semanaMin)}</p></div>
            <div className="rounded-2xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Dias de trabalho</p><p className="font-display text-2xl font-semibold">{diasTrab} <span className="text-sm font-normal text-muted-foreground">de 7</span></p></div>
            <div className="col-span-2 flex flex-col gap-2 sm:col-span-1 sm:justify-center">
              <select aria-label="Aplicar modelo" disabled={ocupado} className={selectCls + " rounded-full"} value=""
                onChange={(e) => {
                  const v = e.target.value; if (!v || !confirmarSubstituir()) return;
                  const sem = v === "padrao" ? doPadrao() : v.startsWith("prof:") ? deProfissional(v.slice(5)) : MODELOS.find((m) => m.id === v)?.semana ?? {};
                  void rodar(() => aplicar(sem, todos), "Expediente aplicado");
                }}>
                <option value="">Aplicar modelo…</option>
                {MODELOS.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
                {horarios.length > 0 && <option value="padrao">Igual ao expediente padrão</option>}
                {barbeiros.filter((b) => b.id !== atual && barbeiroHorarios.some((h) => h.barbeiro_id === b.id)).map((b) => <option key={b.id} value={`prof:${b.id}`}>Copiar de {b.nome}</option>)}
              </select>
            </div>
          </div>

          {doBarbeiro.length === 0 && (
            <p className="mt-3 rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive">Este profissional ainda não tem expediente: clientes não conseguem agendar com ele. Aplique um modelo ou abra os dias abaixo.</p>
          )}

          <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_16rem]">
            <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
              {DIAS_SEMANA.map((nomeDia, dia) => {
                const ints = doDia(dia);
                const aberto = ints.length > 0;
                return (
                  <li key={nomeDia} className="p-3 sm:p-4">
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <Switch checked={aberto} disabled={ocupado} aria-label={`${nomeDia} aberto`}
                          onCheckedChange={(v) => void rodar(() => aplicar({ [dia]: v ? [{ inicio: "09:00", fim: "18:00" }] : [] }, [dia]), v ? `${nomeDia}: aberto` : `${nomeDia}: folga`)} />
                        <div className="min-w-0">
                          <p className="font-medium">{nomeDia}</p>
                          <p className="text-xs text-muted-foreground">{aberto ? formatarDuracao(minutosDia(ints)) : "Folga"}</p>
                        </div>
                      </div>
                      {aberto && (
                        <div className="flex shrink-0 gap-1">
                          <Button size="sm" variant="ghost" className="rounded-full" onClick={() => { setNovoDia(novoDia === dia ? null : dia); setEditando(null); }}><Plus className="mr-1 h-3.5 w-3.5" />Intervalo</Button>
                          <Button size="sm" variant="ghost" className="rounded-full" onClick={() => { setCopiarDe(dia); setDestinos([]); }}><Copy className="mr-1 h-3.5 w-3.5" /><span className="hidden sm:inline">Copiar para…</span><span className="sm:hidden">Copiar</span></Button>
                        </div>
                      )}
                    </div>
                    {aberto && (
                      <div className="mt-2 flex flex-wrap gap-2 pl-0 sm:pl-14">
                        {ints.map((h) => editando === h.id ? (
                          <form key={h.id} className="flex flex-wrap items-center gap-2 rounded-2xl bg-muted p-2"
                            onSubmit={(e) => {
                              e.preventDefault();
                              const f = new FormData(e.currentTarget);
                              const inicio = String(f.get("inicio")), fim = String(f.get("fim"));
                              if (fim <= inicio) return void toast.error("O fim precisa ser depois do início");
                              if (sobrepoe(ints.filter((x) => x.id !== h.id), { inicio, fim })) return void toast.error("Sobrepõe outro intervalo do dia");
                              void rodar(async () => { await salvarBarbeiroHorario({ id: h.id, barbeiro_id: h.barbeiro_id, dia_semana: dia, inicio, fim }); setEditando(null); }, "Intervalo atualizado");
                            }}>
                            <Input name="inicio" type="time" defaultValue={hm(h.inicio)} className="h-10 w-28" aria-label="Início" />
                            <Input name="fim" type="time" defaultValue={hm(h.fim)} className="h-10 w-28" aria-label="Fim" />
                            <Button type="submit" size="sm" className="rounded-full" disabled={ocupado}>Salvar</Button>
                            <Button type="button" size="icon" variant="ghost" aria-label="Remover intervalo" onClick={() => void rodar(() => removerBarbeiroHorario(h.id), "Intervalo removido")}><Trash2 className="h-4 w-4" /></Button>
                            <Button type="button" size="sm" variant="ghost" onClick={() => setEditando(null)}>Cancelar</Button>
                          </form>
                        ) : (
                          <span key={h.id} className="inline-flex items-center overflow-hidden rounded-full border border-border bg-muted text-sm">
                            <button type="button" className="min-h-9 px-3 hover:bg-background/60" onClick={() => { setEditando(h.id); setNovoDia(null); }} aria-label={`Editar ${hm(h.inicio)} a ${hm(h.fim)}`}>
                              {hm(h.inicio)}–{hm(h.fim)}
                            </button>
                            {(() => {
                              const p = dividirPausa(h, { inicio: "12:00", fim: "13:00" }) ? { inicio: "12:00", fim: "13:00" } : pausaSugerida(h);
                              const partes = p && dividirPausa(h, p);
                              return partes ? (
                                <button type="button" disabled={ocupado} title={`Pausa ${p!.inicio}–${p!.fim}`} className="flex min-h-9 items-center gap-1 border-l border-border px-2.5 text-xs text-muted-foreground hover:bg-background/60"
                                  onClick={() => void rodar(async () => {
                                    await salvarBarbeiroHorario({ id: h.id, barbeiro_id: h.barbeiro_id, dia_semana: dia, ...partes[0] });
                                    await salvarBarbeiroHorario({ barbeiro_id: h.barbeiro_id, dia_semana: dia, ...partes[1] });
                                  }, `Pausa ${p!.inicio}–${p!.fim} adicionada`)}>
                                  <Coffee className="h-3.5 w-3.5" /> Pausa
                                </button>
                              ) : null;
                            })()}
                          </span>
                        ))}
                      </div>
                    )}
                    {novoDia === dia && (
                      <form className="mt-3 flex flex-wrap items-center gap-2 sm:pl-14"
                        onSubmit={(e) => {
                          e.preventDefault();
                          const f = new FormData(e.currentTarget);
                          const inicio = String(f.get("inicio")), fim = String(f.get("fim"));
                          if (!atual || fim <= inicio) return void toast.error("O fim precisa ser depois do início");
                          if (sobrepoe(ints, { inicio, fim })) return void toast.error("Esse intervalo se sobrepõe a outro do mesmo dia");
                          void rodar(async () => { await salvarBarbeiroHorario({ barbeiro_id: atual, dia_semana: dia, inicio, fim }); setNovoDia(null); }, "Intervalo adicionado");
                        }}>
                        <Input name="inicio" type="time" defaultValue={ints.length ? hm(ints[ints.length - 1]!.fim) : "09:00"} className="h-10 w-28" aria-label="Início" />
                        <Input name="fim" type="time" defaultValue="18:00" className="h-10 w-28" aria-label="Fim" />
                        <Button type="submit" size="sm" className="rounded-full" disabled={ocupado}>Adicionar</Button>
                        <Button type="button" size="sm" variant="ghost" onClick={() => setNovoDia(null)}>Cancelar</Button>
                      </form>
                    )}
                  </li>
                );
              })}
            </ul>

            <div className="hidden self-start rounded-2xl border border-border bg-card p-4 lg:sticky lg:top-4 lg:block" aria-hidden>
              <p className="text-sm font-medium">Visão da semana</p>
              <div className="mt-3 space-y-2">
                {DIAS_SEMANA.map((n, d) => (
                  <div key={n} className="flex items-center gap-2 text-xs">
                    <span className="w-8 text-muted-foreground">{n.slice(0, 3)}</span>
                    <div className="relative h-3 flex-1 rounded-full bg-muted">
                      {doDia(d).map((h) => {
                        const ini = 6 * 60, tot = 17 * 60;
                        const l = Math.max(0, (minutos(h.inicio) - ini) / tot) * 100;
                        const w = Math.max(1, (minutos(h.fim) - minutos(h.inicio)) / tot) * 100;
                        return <span key={h.id} className="absolute inset-y-0 rounded-full bg-brand" style={{ left: `${l}%`, width: `${Math.min(w, 100 - l)}%` }} />;
                      })}
                    </div>
                  </div>
                ))}
                <div className="flex justify-between pl-10 text-[10px] text-muted-foreground"><span>06h</span><span>14h</span><span>23h</span></div>
              </div>
            </div>
          </div>

          <Dialog open={copiarDe !== null} onOpenChange={(v) => !v && setCopiarDe(null)}>
            <DialogContent>
              <DialogHeader><DialogTitle>Copiar {copiarDe !== null ? DIAS_SEMANA[copiarDe] : ""} para…</DialogTitle></DialogHeader>
              <div className="flex flex-wrap gap-2">
                {DIAS_SEMANA.map((n, d) => d === copiarDe ? null : (
                  <button key={n} type="button" onClick={() => setDestinos((l) => l.includes(d) ? l.filter((x) => x !== d) : [...l, d])}
                    className={`min-h-10 rounded-full border px-3.5 text-sm ${destinos.includes(d) ? "border-brand bg-brand-soft" : "border-border text-muted-foreground"}`}>{n}</button>
                ))}
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                <button type="button" className="underline" onClick={() => setDestinos([1, 2, 3, 4, 5].filter((d) => d !== copiarDe))}>Segunda a sexta</button>
                <button type="button" className="underline" onClick={() => setDestinos(todos.filter((d) => d !== copiarDe))}>Todos</button>
              </div>
              <p className="text-xs text-muted-foreground">Os horários dos dias escolhidos serão substituídos.</p>
              <DialogFooter>
                <Button className="rounded-full" disabled={!destinos.length || ocupado} onClick={() => {
                  if (copiarDe === null) return;
                  const origem = doDia(copiarDe).map((h) => ({ inicio: hm(h.inicio), fim: hm(h.fim) }));
                  const sem: Semana = Object.fromEntries(destinos.map((d) => [d, origem]));
                  void rodar(async () => { await aplicar(sem, destinos); setCopiarDe(null); }, "Horários copiados");
                }}>Copiar para {destinos.length || ""} dia{destinos.length === 1 ? "" : "s"}</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </>
      )}
    </section>
  );
}

function Folgas() {
  const { barbearia, barbeiros, folgas, bloqueios, salvarFolga, removerFolga, removerBloqueio } = useTenant();
  const tt = useTermos();
  const [aberto, setAberto] = useState(false);
  const fuso = barbearia.fuso;
  const hoje = hojeISO(fuso);
  const fmt = (iso: string) => {
    const l = isoParaLocal(iso, fuso);
    return `${dataBR(l)} ${l.slice(11, 16)}`;
  };
  const legados = bloqueios.filter((b) => b.data >= hoje);

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold">Folgas e bloqueios</h2>
          <p className="text-sm text-muted-foreground">Por {tt.profissional} ou para toda a equipe (feriados, reformas…).</p>
        </div>
        <Button variant="outline" className="min-h-11 rounded-full" onClick={() => setAberto(true)}>
          <CalendarOff className="mr-1.5 h-4 w-4" /> Nova folga
        </Button>
      </div>
      <ul className="mt-4 space-y-2">
        {folgas.length === 0 && legados.length === 0 && (
          <li className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            Nenhuma folga cadastrada.
          </li>
        )}
        {folgas.map((f) => (
          <li key={f.id} className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4">
            <div className="min-w-0 flex-1">
              <p className="font-medium">
                {f.barbeiro_id ? barbeiros.find((b) => b.id === f.barbeiro_id)?.nome ?? cap(tt.profissional) : "Toda a equipe"}
              </p>
              <p className="text-sm text-muted-foreground">
                {fmt(f.inicio)} até {fmt(f.fim)}
                {f.motivo ? ` · ${f.motivo}` : ""}
              </p>
            </div>
            <Button size="icon" variant="ghost" aria-label="Remover folga" onClick={() => removerFolga(f.id).then(() => toast.success("Folga removida"))}>
              <Trash2 className="h-4 w-4" />
            </Button>
          </li>
        ))}
        {legados.map((b) => (
          <li key={b.id} className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4">
            <div className="min-w-0 flex-1">
              <p className="font-medium">Estabelecimento toda</p>
              <p className="text-sm text-muted-foreground">
                {dataBR(b.data)} {b.hora ?? "dia inteiro"}
                {b.motivo ? ` · ${b.motivo}` : ""}
              </p>
            </div>
            <Button size="icon" variant="ghost" aria-label="Remover bloqueio" onClick={() => removerBloqueio(b.id).then(() => toast.success("Bloqueio removido"))}>
              <Trash2 className="h-4 w-4" />
            </Button>
          </li>
        ))}
      </ul>

      <FormDialog
        open={aberto}
        onOpenChange={setAberto}
        titulo="Nova folga"
        descricao={`Horários no fuso do estabelecimento (${fuso ?? "America/Fortaleza"}).`}
        onSubmit={async (f) => {
          const ini = String(f.get("inicio"));
          const fim = String(f.get("fim"));
          if (!ini || !fim || fim <= ini) return void toast.error("O fim precisa ser depois do início");
          const b = String(f.get("barbeiro") ?? "");
          try {
            await salvarFolga({
              barbeiro_id: b || null,
              inicio: localParaISO(ini, fuso),
              fim: localParaISO(fim, fuso),
              motivo: String(f.get("motivo") ?? ""),
            });
            setAberto(false);
            toast.success("Folga criada");
          } catch {
            toast.error("Não foi possível salvar a folga");
          }
        }}
      >
        <Campo label="Para quem">
          <select name="barbeiro" className={selectCls} defaultValue="">
            <option value="">Estabelecimento toda</option>
            {barbeiros.map((b) => (
              <option key={b.id} value={b.id}>
                {b.nome}
              </option>
            ))}
          </select>
        </Campo>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo label="Início">
            <Input name="inicio" type="datetime-local" defaultValue={`${hoje}T00:00`} required />
          </Campo>
          <Campo label="Fim">
            <Input name="fim" type="datetime-local" defaultValue={`${somarDias(hoje, 1)}T00:00`} required />
          </Campo>
        </div>
        <Campo label="Motivo">
          <Input name="motivo" placeholder="Feriado, médico, férias…" />
        </Campo>
      </FormDialog>
    </section>
  );
}

function ExpedientePadrao() {
  const { horarios, salvarHorario, removerHorario } = useTenant();
  const [editando, setEditando] = useState<Horario | null>(null);
  const [aberto, setAberto] = useState(false);
  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold">Expediente padrão do estabelecimento</h2>
          <p className="text-sm text-muted-foreground">
            Copiado automaticamente para cada profissional novo. Depois, ajuste o de cada um acima.
          </p>
        </div>
        <Button
          variant="outline"
          className="min-h-11 rounded-full"
          onClick={() => {
            setEditando(null);
            setAberto(true);
          }}
        >
          <Plus className="mr-1.5 h-4 w-4" /> Novo dia
        </Button>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {horarios.length === 0 && (
          <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground sm:col-span-2 xl:col-span-3">
            Sem expediente padrão: barbeiros novos começam sem horários.
          </p>
        )}
        {[...horarios]
          .sort((a, b) => a.dia_semana - b.dia_semana)
          .map((h) => (
            <div key={h.id} className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{DIAS_SEMANA[h.dia_semana]}</p>
                <p className="text-sm text-muted-foreground">
                  {h.inicio} às {h.fim}
                </p>
              </div>
              <Switch
                checked={h.ativo}
                aria-label="Ativo"
                onCheckedChange={(v) => salvarHorario({ ...h, ativo: v })}
              />
              <Button
                variant="ghost"
                size="sm"
                className="rounded-full"
                onClick={() => {
                  setEditando(h);
                  setAberto(true);
                }}
              >
                Editar
              </Button>
              <Button size="icon" variant="ghost" aria-label="Remover" onClick={() => removerHorario(h.id)}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
      </div>
      <FormDialog
        open={aberto}
        onOpenChange={setAberto}
        titulo={editando ? "Editar dia padrão" : "Novo dia padrão"}
        onSubmit={(f) => {
          salvarHorario({
            id: editando?.id,
            dia_semana: Number(f.get("dia") ?? 1),
            inicio: String(f.get("inicio") ?? "09:00"),
            fim: String(f.get("fim") ?? "18:00"),
            intervalo: editando?.intervalo ?? 30,
            ativo: true,
          })
            .then(() => toast.success("Expediente padrão salvo"))
            .catch(() => toast.error("Não foi possível salvar"));
          setAberto(false);
        }}
      >
        <Campo label="Dia da semana">
          <select name="dia" defaultValue={editando?.dia_semana ?? 1} className={selectCls}>
            {DIAS_SEMANA.map((d, i) => (
              <option key={d} value={i}>
                {d}
              </option>
            ))}
          </select>
        </Campo>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo label="Início">
            <Input name="inicio" type="time" defaultValue={editando?.inicio ?? "09:00"} required />
          </Campo>
          <Campo label="Fim">
            <Input name="fim" type="time" defaultValue={editando?.fim ?? "18:00"} required />
          </Campo>
        </div>
      </FormDialog>
    </section>
  );
}
