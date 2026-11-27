import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Ban,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CircleDollarSign,
  CircleHelp,
  CreditCard,
  EyeOff,
  Heart,
  MessageCircle,
  Plus,
  Star,
  UserX,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useAnivSemana } from "@/components/painel/aniversariantes";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Calendar } from "@/components/ui/calendar";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { formatarTelefone, telefoneCanonico } from "@/lib/telefone";
import { useTenant, useTermos } from "@/lib/tenant";
import { useFotosClientes } from "@/lib/foto-cliente";
import { cap } from "@/lib/segmentos";
import { brl, diaDaSemana, somarDias, type Agendamento, type Barbeiro, type Servico } from "@/lib/tipos";

/* ---------- Preferências de tela (somente visual, salvas no aparelho) ---------- */

export type ModoExibicao = "cheia" | "ajustar";
export type EsquemaCores = "pastel" | "vivido";
export interface PrefsAgenda {
  modo: ModoExibicao;
  cores: EsquemaCores;
  lateral: boolean;
}
const PREFS_PADRAO: PrefsAgenda = { modo: "cheia", cores: "vivido", lateral: true };

export function usePrefsAgenda() {
  const [prefs, setPrefs] = useState<PrefsAgenda>(PREFS_PADRAO);
  useEffect(() => {
    try {
      const s = localStorage.getItem("barbrix:agenda-prefs");
      if (s) setPrefs({ ...PREFS_PADRAO, ...(JSON.parse(s) as Partial<PrefsAgenda>) });
    } catch {
      /* ignora */
    }
  }, []);
  const atualizar = (p: Partial<PrefsAgenda>) =>
    setPrefs((atual) => {
      const novo = { ...atual, ...p };
      localStorage.setItem("barbrix:agenda-prefs", JSON.stringify(novo));
      return novo;
    });
  return [prefs, atualizar] as const;
}

/** Marcações locais (favorito, nota interna, solicitado pelo cliente) — ficam só neste aparelho. */
interface ExtraLocal {
  favorito?: boolean;
  solicitado?: boolean;
  nota?: string;
}
export function useExtrasLocais() {
  const [extras, setExtras] = useState<Record<string, ExtraLocal>>({});
  useEffect(() => {
    try {
      setExtras(JSON.parse(localStorage.getItem("barbrix:agenda-extras") ?? "{}") as Record<string, ExtraLocal>);
    } catch {
      /* ignora */
    }
  }, []);
  const salvar = (id: string, e: Partial<ExtraLocal>) =>
    setExtras((atual) => {
      const novo = { ...atual, [id]: { ...atual[id], ...e } };
      localStorage.setItem("barbrix:agenda-extras", JSON.stringify(novo));
      return novo;
    });
  return [extras, salvar] as const;
}

/* ---------- Helpers ---------- */

const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const MESES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const MESES_LONGOS = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
export const rotuloDia = (d: string) => `${DIAS[diaDaSemana(d)]}, ${Number(d.slice(8, 10))} ${MESES[Number(d.slice(5, 7)) - 1]}`;
export const minutos = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
export const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export const iniciais = (n: string) =>
  n
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");

export function duracaoAg(a: Agendamento, servicos: Servico[], passo: number) {
  if (a.inicio && a.fim) {
    const d = (new Date(a.fim).getTime() - new Date(a.inicio).getTime()) / 60000;
    if (d > 0) return d;
  }
  return servicos.find((s) => s.id === a.servico_id)?.duracao ?? passo;
}
export const formaPagamento = (a: Agendamento) => (a as { forma_pagamento?: string | null }).forma_pagamento ?? null;
export const estaPago = (a: Agendamento) => a.status === "concluido" && !!formaPagamento(a);

function corServico(servicoId: string, servicos: Servico[]) {
  const i = Math.max(0, servicos.findIndex((s) => s.id === servicoId));
  return `var(--agenda-${(i % 6) + 1})`;
}

export const STATUS_INFO: Record<string, { titulo: string; cor: string }> = {
  concluido: { titulo: "Finalizado", cor: "var(--success)" },
  confirmado: { titulo: "Confirmado", cor: "var(--brand)" },
  pendente: { titulo: "Precisa de confirmação", cor: "var(--warning)" },
  falta: { titulo: "Não compareceu", cor: "var(--destructive)" },
  cancelado: { titulo: "Cancelado", cor: "var(--muted-foreground)" },
};

/* ---------- Filtros de destaque ---------- */

export interface Destaques {
  pago: boolean;
  naoPago: boolean;
  confirmada: boolean;
  pendente: boolean;
  falta: boolean;
  favorito: boolean;
  semEstrela: boolean;
}
export const DESTAQUES_VAZIO: Destaques = {
  pago: false,
  naoPago: false,
  confirmada: false,
  pendente: false,
  falta: false,
  favorito: false,
  semEstrela: false,
};
export function destacado(a: Agendamento, d: Destaques, fav: boolean) {
  const grupos: boolean[] = [];
  if (d.pago || d.naoPago) grupos.push((d.pago && estaPago(a)) || (d.naoPago && !estaPago(a)));
  if (d.confirmada || d.pendente || d.falta)
    grupos.push(
      (d.confirmada && (a.status === "confirmado" || a.status === "concluido")) ||
        (d.pendente && a.status === "pendente") ||
        (d.falta && a.status === "falta"),
    );
  if (d.favorito || d.semEstrela) grupos.push((d.favorito && fav) || (d.semEstrela && !fav));
  return grupos.every(Boolean);
}

/* ---------- Barra lateral ---------- */

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  const [aberta, setAberta] = useState(true);
  return (
    <section className="border-t border-border py-5">
      <button onClick={() => setAberta(!aberta)} className="flex w-full items-center justify-between text-sm font-semibold">
        {titulo}
        {aberta ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
      </button>
      {aberta && <div className="mt-4">{children}</div>}
    </section>
  );
}

function Opcao({ marcado, onChange, icone, children }: { marcado: boolean; onChange: (v: boolean) => void; icone?: React.ReactNode; children: React.ReactNode }) {
  return (
    <label className="flex min-h-9 cursor-pointer items-center gap-3 text-sm">
      <Checkbox checked={marcado} onCheckedChange={(v) => onChange(v === true)} />
      {icone}
      <span>{children}</span>
    </label>
  );
}

const Grupo = ({ titulo, children }: { titulo: string; children: React.ReactNode }) => (
  <div className="mb-4 border-b border-border pb-4 last:border-0">
    <p className="mb-2 text-sm text-muted-foreground">{titulo}</p>
    <div className="space-y-1">{children}</div>
  </div>
);

export function LateralAgenda({
  dia,
  onDia,
  barbeiros,
  selecionados,
  onSelecionados,
  trabalhando,
  destaques,
  onDestaques,
  fechado,
  onFecharDia,
  onReabrirDia,
}: {
  dia: string;
  onDia: (d: string) => void;
  barbeiros: Barbeiro[];
  selecionados: string[];
  onSelecionados: (ids: string[]) => void;
  trabalhando: Set<string>;
  destaques: Destaques;
  onDestaques: (d: Destaques) => void;
  fechado: boolean;
  onFecharDia: () => void;
  onReabrirDia?: (() => void) | undefined;
}) {
  const [rascunhoEq, setRascunhoEq] = useState(selecionados);
  const [rascunho, setRascunho] = useState(destaques);
  useEffect(() => setRascunhoEq(selecionados), [selecionados]);
  useEffect(() => setRascunho(destaques), [destaques]);
  const dataSel = new Date(`${dia}T12:00:00`);
  const r = (k: keyof Destaques) => ({ marcado: rascunho[k], onChange: (v: boolean) => setRascunho({ ...rascunho, [k]: v }) });
  const todos = rascunhoEq.length === barbeiros.length;

  return (
    <div className="px-4 pb-6">
      <div className="pt-2">
        <Calendar
          mode="single"
          selected={dataSel}
          month={dataSel}
          onMonthChange={(m) => onDia(`${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, "0")}-01`)}
          onSelect={(d) => d && onDia(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`)}
          weekStartsOn={1}
          formatters={{ formatWeekdayName: (d) => DIAS[d.getDay()] ?? "", formatCaption: (d) => `${MESES_LONGOS[d.getMonth()]} ${d.getFullYear()}` }}
          className="-mx-3 w-full p-0 pt-2"
          classNames={{ today: "bg-transparent" }}
          modifiers={{ hoje: new Date() }}
          modifiersClassNames={{ hoje: "[&>button]:!mx-auto [&>button]:!size-9 [&>button]:!rounded-full [&>button]:!bg-destructive/10 [&>button]:!font-bold [&>button]:!text-destructive" }}
        />
      </div>

      <p className="mt-2 text-sm font-semibold">Pular por semana</p>
      {[1, -1].map((sinal) => (
        <div key={sinal} className="mt-2 grid grid-cols-6 divide-x divide-border text-center text-sm">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <button key={n} onClick={() => onDia(somarDias(dia, sinal * n * 7))} className="rounded py-1.5 hover:bg-muted">
              {sinal > 0 ? "+" : "-"}
              {n}
            </button>
          ))}
        </div>
      ))}

      <div className="mt-5">
        <Secao titulo="Funcionários e recursos">
          <div className="space-y-1">
            <Opcao marcado={todos} onChange={(v) => setRascunhoEq(v ? barbeiros.map((b) => b.id) : [])}>
              Selecionar tudo
            </Opcao>
            {barbeiros.map((b) => (
              <div key={b.id} className="flex items-center justify-between">
                <Opcao
                  marcado={rascunhoEq.includes(b.id)}
                  onChange={(v) => setRascunhoEq(v ? [...rascunhoEq, b.id] : rascunhoEq.filter((x) => x !== b.id))}
                >
                  {b.nome}
                </Opcao>
                <span
                  title={trabalhando.has(b.id) ? "Trabalhando hoje" : "Sem expediente"}
                  className={`h-2.5 w-2.5 rounded-full ${trabalhando.has(b.id) ? "bg-success" : "bg-border"}`}
                />
              </div>
            ))}
          </div>
          <Button className="mt-4 h-11 w-full font-bold uppercase" disabled={rascunhoEq.length === 0} onClick={() => onSelecionados(rascunhoEq)}>
            Aplicar
          </Button>
        </Secao>

        <Secao titulo="Destacar agendamentos">
          <Grupo titulo="Pagamentos">
            <Opcao {...r("pago")} icone={<CircleDollarSign className="h-5 w-5 text-success" />}>Pago</Opcao>
            <Opcao {...r("naoPago")} icone={<CircleDollarSign className="h-5 w-5 text-muted-foreground" />}>Não pago</Opcao>
          </Grupo>
          <Grupo titulo="Status da reserva">
            <Opcao {...r("confirmada")} icone={<Check className="h-5 w-5 rounded-full bg-success p-0.5 text-background" />}>Confirmada</Opcao>
            <Opcao {...r("pendente")} icone={<CircleHelp className="h-5 w-5 text-warning" />}>Precisa de confirmação</Opcao>
            <Opcao {...r("falta")} icone={<EyeOff className="h-5 w-5 text-destructive" />}>Não comparecimento</Opcao>
          </Grupo>
          <Grupo titulo="Detalhes">
            <Opcao {...r("favorito")} icone={<Star className="h-5 w-5 fill-foreground" />}>Favoritado</Opcao>
            <Opcao {...r("semEstrela")} icone={<Star className="h-5 w-5" />}>Sem estrela</Opcao>
          </Grupo>
          <div className="space-y-2">
            <Button variant="outline" className="h-11 w-full font-bold uppercase" onClick={() => onDestaques(DESTAQUES_VAZIO)}>
              Limpar
            </Button>
            <Button className="h-11 w-full font-bold uppercase" onClick={() => onDestaques(rascunho)}>
              Aplicar
            </Button>
          </div>
        </Secao>

        <section className="border-t border-border pt-5">
          {fechado ? (
            onReabrirDia && (
              <Button variant="outline" className="h-11 w-full" onClick={onReabrirDia}>
                Reabrir o dia
              </Button>
            )
          ) : (
            <Button variant="ghost" className="h-11 w-full text-muted-foreground" onClick={onFecharDia}>
              <Ban className="mr-2 h-4 w-4" /> Fechar este dia
            </Button>
          )}
        </section>
      </div>
    </div>
  );
}

/* ---------- Grade de horários ---------- */

export interface ColunaGrade {
  chave: string;
  titulo: string;
  sub: string;
  avatar?: string | undefined;
  dia: string;
  barbeiroId: string | null;
  ags: Agendamento[];
  /** Horários (HH:mm) dentro do expediente; vazio = sem informação (sem hachura). */
  expediente?: Set<string>;
  onTitulo?: () => void;
  /** Folgas/bloqueios do barbeiro (ou da barbearia) neste dia, em minutos locais. */
  blocos?: { id: string; de: number; ate: number; motivo: string }[];
}

export type AcaoSlot = "agendamento" | "bloqueio" | "folga";

const HORA_PX = 96;

export function GradeAgenda({
  colunas,
  inicioMin,
  fimMin,
  passo,
  servicos,
  prefs,
  agoraMin,
  diaHoje,
  extras,
  destaques,
  onAbrir,
  onNovo,
  onSoltar,
  onAcao,
  onBloco,
  revelarId,
}: {
  colunas: ColunaGrade[];
  inicioMin: number;
  fimMin: number;
  passo: number;
  servicos: Servico[];
  prefs: PrefsAgenda;
  agoraMin: number;
  diaHoje: string;
  extras: Record<string, ExtraLocal>;
  destaques: Destaques;
  onAbrir: (a: Agendamento) => void;
  onNovo: (dia: string, hora: string, barbeiro: string | null) => void;
  onSoltar: (a: Agendamento, dia: string, hora: string, barbeiro: string | null) => void;
  onAcao?: (acao: AcaoSlot, dia: string, hora: string, barbeiro: string | null) => void;
  onBloco?: (id: string, motivo: string) => void;
  revelarId?: string | null;
}) {
  const anivSemana = useAnivSemana();
  const gradeRef = useRef<HTMLDivElement>(null);
  const reveladoRef = useRef<string | null>(null);
  const arrastando = useRef<Agendamento | null>(null);
  const [menu, setMenu] = useState<{ chave: string; dia: string; min: number; barbeiro: string | null; lado: "right" | "left" | "bottom" } | null>(null);
  useEffect(() => {
    if (!menu) return;
    const fechar = (e: KeyboardEvent) => e.key === "Escape" && setMenu(null);
    window.addEventListener("keydown", fechar);
    return () => window.removeEventListener("keydown", fechar);
  }, [menu]);
  const [alvo, setAlvo] = useState<string | null>(null);
  useEffect(() => {
    if (!revelarId || reveladoRef.current === revelarId || !window.matchMedia("(max-width: 639px)").matches) return;
    const cartao = Array.from(gradeRef.current?.querySelectorAll<HTMLElement>("[data-agendamento-id]") ?? [])
      .find((el) => el.dataset["agendamentoId"] === revelarId);
    if (!cartao) return;
    const frame = requestAnimationFrame(() => {
      cartao.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
      const grade = gradeRef.current;
      if (grade) {
        const regua = Number.parseFloat(getComputedStyle(grade.firstElementChild ?? grade).getPropertyValue("--agenda-regua")) || 56;
        const esquerda = cartao.getBoundingClientRect().left - grade.getBoundingClientRect().left + grade.scrollLeft;
        grade.scrollLeft = Math.max(0, esquerda - regua - 9);
      }
      reveladoRef.current = revelarId;
    });
    return () => cancelAnimationFrame(frame);
  }, [revelarId, colunas]);
  const horas = useMemo(() => {
    const l: number[] = [];
    for (let m = Math.floor(inicioMin / 60) * 60; m < fimMin; m += 60) l.push(m);
    return l;
  }, [inicioMin, fimMin]);
  const base = horas[0] ?? inicioMin;
  const TOPO = 14; // respiro abaixo do cabeçalho para o primeiro horário
  const altura = ((fimMin - base) / 60) * HORA_PX + TOPO;
  const y = (m: number) => TOPO + ((m - base) / 60) * HORA_PX;
  const minColuna = prefs.modo === "cheia" ? "minmax(260px,1fr)" : "minmax(120px,1fr)";
  const vivido = prefs.cores === "vivido";

  const horaDoClique = (e: React.MouseEvent | React.DragEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const m = base + ((e.clientY - r.top - TOPO) / HORA_PX) * 60;
    const snap = Math.max(base, Math.min(fimMin - passo, Math.floor(m / passo) * passo));
    return hhmm(snap);
  };

  return (
    <div ref={gradeRef} className="isolate min-w-0 overflow-auto rounded-2xl border border-border bg-card [contain:inline-size]">
      <div className={`grid w-full [--agenda-regua:56px] sm:[--agenda-regua:64px] sm:[--agenda-coluna:var(--agenda-desktop-track)] ${colunas.length === 1 ? "[--agenda-coluna:minmax(0,1fr)]" : "[--agenda-coluna:minmax(220px,1fr)]"}`} style={{ "--agenda-desktop-track": minColuna, gridTemplateColumns: `var(--agenda-regua) repeat(${colunas.length}, var(--agenda-coluna))` } as React.CSSProperties}>
        {/* Cabeçalho */}
        <div className="sticky left-0 top-0 z-30 border-b border-border bg-card" />
        {colunas.map((c) => (
          <button
            key={c.chave}
            onClick={c.onTitulo}
            disabled={!c.onTitulo}
            className="sticky top-0 z-20 flex min-w-0 items-center gap-3 border-b border-l border-border bg-card px-4 py-3 text-left shadow-[0_6px_10px_-8px_color-mix(in_oklab,var(--foreground)_25%,transparent)] enabled:hover:bg-muted/50"
          >
            {c.avatar ? (
              <img src={c.avatar} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover" />
            ) : (
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-muted text-sm text-muted-foreground">{iniciais(c.titulo)}</span>
            )}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{c.titulo}</span>
              <span className="block truncate text-xs text-muted-foreground">{c.sub}</span>
            </span>
            {c.onTitulo && <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />}
          </button>
        ))}

        {/* Régua de horas */}
        <div className="sticky left-0 z-10 bg-card" style={{ height: altura }}>
          {horas.map((h) => (
            <span key={h} className="absolute right-3 -translate-y-1/2 text-xs text-muted-foreground" style={{ top: y(h) }}>
              {hhmm(h).replace(/^0/, "")}
            </span>
          ))}
          {colunas.some((c) => c.dia === diaHoje) && agoraMin >= base && agoraMin <= fimMin && (
            <span
              aria-label={`Agora ${hhmm(agoraMin)}`}
              className="absolute right-1 z-20 -translate-y-1/2 rounded-full border border-destructive/40 bg-card px-1.5 text-[11px] font-semibold tabular-nums text-destructive"
              style={{ top: y(agoraMin) }}
            >
              {hhmm(agoraMin)}
            </span>
          )}
        </div>

        {colunas.map((c) => {
          const ehHoje = c.dia === diaHoje;
          const foraExp: { de: number; ate: number }[] = [];
          if (c.expediente) {
            for (let m = base; m < fimMin; m += passo) {
              if (!c.expediente.has(hhmm(m))) {
                const ult = foraExp[foraExp.length - 1];
                if (ult && ult.ate === m) ult.ate = m + passo;
                else foraExp.push({ de: m, ate: m + passo });
              }
            }
          }
          return (
            <div
              key={c.chave}
              className={`relative min-w-0 overflow-clip border-l border-border ${alvo === c.chave ? "bg-brand-soft/40" : ""}`}
              style={{ height: altura }}
              onClick={(e) => {
                if (e.target !== e.currentTarget) return;
                const hora = horaDoClique(e);
                if (!onAcao) return onNovo(c.dia, hora, c.barbeiroId);
                const r = e.currentTarget.getBoundingClientRect();
                const lado = r.right + 280 < window.innerWidth ? "right" : r.left > 280 ? "left" : "bottom";
                setMenu({ chave: c.chave, dia: c.dia, min: minutos(hora), barbeiro: c.barbeiroId, lado });
              }}
              onDragOver={(e) => {
                const a = arrastando.current;
                if (a && (!c.barbeiroId || c.barbeiroId === a.barbeiro_id)) {
                  e.preventDefault();
                  setAlvo(c.chave);
                }
              }}
              onDragLeave={() => setAlvo(null)}
              onDrop={(e) => {
                e.preventDefault();
                setAlvo(null);
                const a = arrastando.current;
                arrastando.current = null;
                if (a) onSoltar(a, c.dia, horaDoClique(e), c.barbeiroId);
              }}
            >
              {/* Linhas */}
              {horas.map((h) => (
                <div key={h} className="pointer-events-none absolute inset-x-0" style={{ top: y(h) }}>
                  <div className="border-t border-border" />
                  <div className="border-t border-dashed border-border/70" style={{ marginTop: HORA_PX / 2 - 1 }} />
                </div>
              ))}
              {foraExp.map((f) => (
                <div
                  key={f.de}
                  className="pointer-events-none absolute inset-x-0"
                  style={{
                    top: y(f.de),
                    height: y(f.ate) - y(f.de),
                    background: "repeating-linear-gradient(135deg, var(--muted) 0 6px, transparent 6px 12px)",
                  }}
                />
              ))}
              {(c.blocos ?? []).map((b) => {
                const de = Math.max(b.de, base), ate = Math.min(b.ate, fimMin);
                if (ate <= de) return null;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => onBloco?.(b.id, b.motivo)}
                    title="Toque para remover"
                    className="absolute inset-x-1 z-[4] overflow-hidden rounded-md border border-dashed border-muted-foreground/50 px-2 py-1 text-left text-xs text-muted-foreground hover:border-foreground"
                    style={{ top: y(de) + 1, height: Math.max(y(ate) - y(de) - 2, 18), background: "repeating-linear-gradient(135deg, var(--muted) 0 6px, var(--card) 6px 12px)" }}
                  >
                    <span className="rounded bg-card/90 px-1 font-medium">{hhmm(b.de)} - {hhmm(b.ate)} · {b.motivo || "Bloqueio"}</span>
                  </button>
                );
              })}
              {menu?.chave === c.chave && (
                <Popover open onOpenChange={(open) => { if (!open) setMenu(null); }}>
                  <PopoverAnchor asChild>
                    <div
                      className="pointer-events-none absolute inset-x-1 z-40 rounded-md border-2 border-dashed border-foreground/60 bg-card px-2 py-0.5 text-xs font-semibold shadow-md"
                      style={{ top: y(menu.min) + 1, height: Math.max((passo / 60) * HORA_PX - 2, 20) }}
                    >
                      {hhmm(menu.min)} - {hhmm(menu.min + passo)}
                    </div>
                  </PopoverAnchor>
                  <PopoverContent
                    role="menu"
                    aria-label="Ações do horário"
                    side={menu.lado}
                    align="start"
                    alignOffset={menu.lado === "bottom" ? 0 : -40}
                    sideOffset={8}
                    collisionPadding={12}
                    className="w-64 max-w-[calc(100vw-24px)] overflow-hidden rounded-xl p-0 shadow-xl"
                  >
                    {([
                      ["agendamento", "Novo agendamento"],
                      ["bloqueio", "Novo bloqueio de horário"],
                      ["folga", "Adicionar folga"],
                    ] as const).map(([k, t]) => (
                      <Button
                        key={k}
                        role="menuitem"
                        variant="ghost"
                        type="button"
                        className="h-auto w-full whitespace-normal rounded-none border-b border-border px-4 py-5 text-center text-sm font-bold uppercase last:border-0"
                        onClick={() => {
                          setMenu(null);
                          onAcao?.(k, menu.dia, hhmm(menu.min), menu.barbeiro);
                        }}
                      >
                        {t}
                      </Button>
                    ))}
                  </PopoverContent>
                </Popover>
              )}
              {ehHoje && agoraMin >= base && agoraMin <= fimMin && (
                <div className="pointer-events-none absolute inset-x-0 z-10 h-0.5 -translate-y-1/2 bg-destructive" style={{ top: y(agoraMin) }}>
                  <span className="absolute -left-1 -top-[3px] h-2 w-2 rounded-full bg-destructive" />
                </div>
              )}
              {c.ags.map((a) => {
                const ini = minutos(a.data_hora.slice(11, 16));
                const dur = duracaoAg(a, servicos, passo);
                const srv = servicos.find((s) => s.id === a.servico_id);
                const cor = corServico(a.servico_id, servicos);
                const fav = !!extras[a.id]?.favorito;
                const apagado = !destacado(a, destaques, fav);
                const h = Math.max((dur / 60) * HORA_PX - 4, 30);
                return (
                  <button
                    key={a.id}
                    data-agendamento-id={a.id}
                    title={`${a.data_hora.slice(11, 16)} - ${hhmm(ini + dur)} · ${a.cliente} · ${srv?.nome ?? ""}`}
                    draggable
                    onDragStart={() => (arrastando.current = a)}
                    onDragEnd={() => {
                      arrastando.current = null;
                      setAlvo(null);
                    }}
                    onClick={() => onAbrir(a)}
                    className={`absolute left-2 right-2 z-[5] overflow-hidden rounded-md px-2.5 py-1.5 text-left text-xs shadow-sm transition hover:shadow-md hover:brightness-[1.03] ${
                      apagado ? "opacity-25" : ""
                    } ${a.status === "falta" ? "line-through decoration-1" : ""}`}
                    style={{
                      top: y(ini) + 2,
                      height: Math.min(h, Math.max(0, altura - y(ini) - 2)),
                      color: "var(--agenda-texto)",
                      background: vivido ? cor : `color-mix(in oklab, ${cor} 28%, var(--card))`,
                      borderLeft: vivido ? undefined : `4px solid ${cor}`,
                    }}
                  >
                    <span className="absolute right-1.5 top-1.5 flex items-center gap-1">
                      {fav && <Star className="h-3.5 w-3.5 fill-current" />}
                      {a.status === "pendente" && <CircleHelp className="h-4 w-4 text-warning" />}
                      {a.status === "falta" && <EyeOff className="h-4 w-4 text-destructive" />}
                      <CircleDollarSign className={`h-4 w-4 ${estaPago(a) ? "text-success" : "opacity-40"}`} />
                    </span>
                    <span className="block font-semibold">
                      {a.data_hora.slice(11, 16)} - {hhmm(ini + dur)}
                    </span>
                    {h >= 52 && (
                      <span className="block sm:hidden">
                        <b className="block truncate">{a.cliente}{anivSemana.has(a.cliente_whatsapp ?? "") && <span role="img" aria-label="Aniversário esta semana"> 🎂</span>}</b>
                        <span className="block truncate opacity-80">{srv?.nome}</span>
                      </span>
                    )}
                    <span className={`${h >= 52 ? "hidden sm:block" : "block"} pr-12 ${h > 60 ? "" : "truncate"}`}>
                      <b className={h > 60 ? "mt-1 block uppercase" : ""}>{a.cliente}{anivSemana.has(a.cliente_whatsapp ?? "") && <span role="img" aria-label="Aniversário esta semana"> 🎂</span>}</b>
                      {h > 60 ? <span className="block opacity-80">{srv?.nome}</span> : <> · {srv?.nome}</>}
                    </span>
                    {a.encaixe && h > 60 && <span className="mt-1 inline-block rounded bg-card/60 px-1.5 text-[10px]">encaixe</span>}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- Configurações do calendário ---------- */

function CartaoOpcao({ ativo, titulo, onClick, children }: { ativo: boolean; titulo: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`overflow-hidden rounded-xl border bg-card text-left transition ${ativo ? "border-foreground ring-1 ring-foreground" : "border-border hover:border-muted-foreground"}`}
    >
      <span className="flex items-center gap-3 px-4 py-4 text-sm">
        <span className={`grid h-6 w-6 place-items-center rounded-full border-2 ${ativo ? "border-foreground bg-foreground" : "border-border"}`}>
          {ativo && <span className="h-2 w-2 rounded-full bg-background" />}
        </span>
        {titulo}
      </span>
      <span className="block h-28 px-1">{children}</span>
    </button>
  );
}

function MiniColunas({ n }: { n: number }) {
  return (
    <span className="flex h-full">
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className="flex-1 border-r border-border px-1.5 last:border-0">
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-muted" />
            <span className="h-1.5 flex-1 rounded bg-muted" />
          </span>
          <span className="mt-6 block border-t border-dashed border-border" />
          <span className="mt-5 block border-t border-border" />
          <span className="mt-5 block border-t border-dashed border-border" />
        </span>
      ))}
    </span>
  );
}

function MiniBlocos({ vivido }: { vivido: boolean }) {
  const bloco = (cor: string, cls: string) => (
    <span
      className={`absolute rounded-sm ${cls}`}
      style={{ background: vivido ? cor : `color-mix(in oklab, ${cor} 25%, var(--card))`, borderLeft: vivido ? undefined : `3px solid ${cor}` }}
    >
      <span className="m-1.5 block h-1.5 w-2/3 rounded bg-foreground/25" />
      <span className="mx-1.5 block h-1.5 rounded bg-foreground/15" />
    </span>
  );
  return (
    <span className="relative block h-full">
      <span className="absolute inset-x-0 top-0 h-4" style={{ background: "repeating-linear-gradient(135deg, var(--muted) 0 5px, transparent 5px 10px)" }} />
      {bloco("var(--agenda-5)", "left-[8%] top-6 h-14 w-[38%]")}
      {bloco("var(--agenda-3)", "left-[50%] top-12 h-16 w-[18%]")}
      {bloco("var(--agenda-6)", "left-[70%] top-9 h-14 w-[18%]")}
    </span>
  );
}

export function ConfigAgenda({ aberto, onFechar, prefs, onPrefs }: { aberto: boolean; onFechar: () => void; prefs: PrefsAgenda; onPrefs: (p: Partial<PrefsAgenda>) => void }) {
  return (
    <Dialog open={aberto} onOpenChange={(v) => !v && onFechar()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">Configurações do calendário</DialogTitle>
          <DialogDescription>Ajustes de visualização salvos neste aparelho.</DialogDescription>
        </DialogHeader>
        <div className="space-y-7">
          <div>
            <p className="mb-3 text-sm font-semibold">Modo de exibição</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <CartaoOpcao ativo={prefs.modo === "cheia"} titulo="Tela cheia" onClick={() => onPrefs({ modo: "cheia" })}>
                <MiniColunas n={3} />
              </CartaoOpcao>
              <CartaoOpcao ativo={prefs.modo === "ajustar"} titulo="Ajustar à tela" onClick={() => onPrefs({ modo: "ajustar" })}>
                <MiniColunas n={5} />
              </CartaoOpcao>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">Tela cheia deixa as colunas largas com rolagem lateral; ajustar à tela mostra todos os profissionais de uma vez.</p>
          </div>
          <div>
            <p className="mb-3 text-sm font-semibold">Esquema de cores</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <CartaoOpcao ativo={prefs.cores === "pastel"} titulo="Pastel" onClick={() => onPrefs({ cores: "pastel" })}>
                <MiniBlocos vivido={false} />
              </CartaoOpcao>
              <CartaoOpcao ativo={prefs.cores === "vivido"} titulo="Vívido" onClick={() => onPrefs({ cores: "vivido" })}>
                <MiniBlocos vivido />
              </CartaoOpcao>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ---------- Detalhe do agendamento ---------- */

const CampoFlutuante = ({ rotulo, valor }: { rotulo: string; valor: string }) => (
  <div className="relative rounded-lg border border-border px-4 pb-3 pt-4">
    <span className="absolute -top-2.5 left-3 bg-background px-1 text-sm text-muted-foreground">{rotulo}</span>
    <span className="font-medium">{valor}</span>
  </div>
);

const FORMAS: Record<string, string> = { dinheiro: "Dinheiro", pix: "Pix", debito: "Débito", credito: "Crédito", outro: "Outro" };

export function DetalheAgendamento({
  ag,
  servicos,
  barbeiros,
  passo,
  extras,
  onExtra,
  onFechar,
  onStatus,
  onRemarcar,
  onReservarNovamente,
}: {
  ag: Agendamento | null;
  servicos: Servico[];
  barbeiros: Barbeiro[];
  passo: number;
  extras: Record<string, ExtraLocal>;
  onExtra: (id: string, e: Partial<ExtraLocal>) => void;
  onFechar: () => void;
  onStatus: (a: Agendamento, s: Agendamento["status"], msg: string) => Promise<void>;
  onRemarcar: (a: Agendamento) => void;
  onReservarNovamente: (a: Agendamento) => void;
}) {
  const anivSemana = useAnivSemana();
  const tt = useTermos();
  const [aba, setAba] = useState<"agendamento" | "info">("agendamento");
  const [forma, setForma] = useState<string>("");
  const [mensagem, setMensagem] = useState("");
  const { clientes } = useTenant();
  const caminhoFoto = ag?.cliente_whatsapp
    ? clientes.find((c) => c.whatsapp === ag.cliente_whatsapp)?.foto ?? null
    : null;
  const fotoUrl = useFotosClientes([caminhoFoto]).get(caminhoFoto ?? "");
  useEffect(() => {
    setAba("agendamento");
    setMensagem("");
    setForma(ag ? (formaPagamento(ag) ?? "") : "");
  }, [ag?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!ag) return null;
  const info = STATUS_INFO[ag.status] ?? { titulo: ag.status, cor: "var(--muted-foreground)" };
  const srv = servicos.find((s) => s.id === ag.servico_id);
  const barb = barbeiros.find((b) => b.id === ag.barbeiro_id);
  const ini = minutos(ag.data_hora.slice(11, 16));
  const dur = duracaoAg(ag, servicos, passo);
  const extra = extras[ag.id] ?? {};
  const pago = ag.status === "concluido" && !!forma;
  const ativo = ag.status === "pendente" || ag.status === "confirmado";

  const salvarForma = async (f: string) => {
    setForma(f);
    const { data, error } = await supabase.rpc("painel_forma_pagamento", { _id: ag.id, _forma: (f || null) as string });
    const r = data as { ok?: boolean; erro?: string } | null;
    if (error || !r?.ok) toast.error(r?.erro ?? "Não foi possível salvar.");
    else toast.success("Forma de pagamento salva");
  };

  return (
    <Sheet open onOpenChange={(v) => !v && onFechar()}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-md [&>button]:hidden">
        <SheetTitle className="sr-only">Agendamento de {ag.cliente}</SheetTitle>
        {/* Cabeçalho de status */}
        <div className="px-5 pb-12 pt-5 text-background" style={{ background: info.cor }}>
          <div className="flex items-start gap-4">
            <button onClick={onFechar} aria-label="Fechar" className="mt-1 rounded-full p-1 hover:bg-background/15">
              <X className="h-6 w-6" />
            </button>
            <div>
              <p className="font-display text-2xl font-bold uppercase leading-tight">{info.titulo}</p>
              <p className="mt-1 text-xs opacity-90">ID da reserva: {ag.id.slice(0, 8).toUpperCase()}</p>
            </div>
          </div>
        </div>
        {/* Cliente */}
        <Link
          to="/painel/clientes"
          className="relative z-10 mx-5 -mt-8 flex items-center gap-4 rounded-xl border border-border bg-card p-4 shadow-[var(--shadow-soft)] hover:bg-muted/40"
        >
          {fotoUrl ? <img src={fotoUrl} alt={ag.cliente} className="h-14 w-14 shrink-0 rounded-full object-cover" /> : <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-muted text-lg text-muted-foreground">{iniciais(ag.cliente)}</span>}
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold">{ag.cliente}{anivSemana.has(ag.cliente_whatsapp ?? "") && <span role="img" aria-label="Aniversário esta semana"> 🎂</span>}</span>
            <span className="block text-sm text-muted-foreground">{ag.cliente_whatsapp ? formatarTelefone(ag.cliente_whatsapp) : "Sem telefone"}</span>
          </span>
          <ChevronRight className="h-5 w-5 text-muted-foreground" />
        </Link>

        <div className="mt-3 flex border-b border-border px-5 text-sm uppercase">
          {(
            [
              ["agendamento", "Agendamento"],
              ["info", "Informações"],
            ] as const
          ).map(([k, t]) => (
            <button
              key={k}
              onClick={() => setAba(k)}
              className={`-mb-px mr-6 border-b-2 py-3 font-medium tracking-wide ${aba === k ? "border-foreground text-foreground" : "border-transparent text-muted-foreground"}`}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5">
          {aba === "agendamento" ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-2">
                <p className="mr-auto font-display text-2xl font-semibold">{rotuloDia(ag.data_hora.slice(0, 10))}</p>
                {ativo && (
                  <Button variant="outline" className="h-10 font-bold uppercase" onClick={() => onRemarcar(ag)}>
                    Remarcar <CalendarClock className="ml-2 h-4 w-4" />
                  </Button>
                )}
              </div>

              <div className="flex items-center rounded-lg border border-border bg-card p-4" style={{ borderLeft: `4px solid ${corServico(ag.servico_id, servicos)}` }}>
                <div className="flex-1">
                  <p className="font-medium">{srv?.nome ?? "Serviço"}</p>
                  <p className="text-sm text-muted-foreground">{dur}min</p>
                </div>
                <p className="font-semibold">{brl(ag.total)}</p>
              </div>

              <div className="grid grid-cols-2 gap-4 pt-1">
                <CampoFlutuante rotulo="Início" valor={ag.data_hora.slice(11, 16)} />
                <CampoFlutuante rotulo="Fim" valor={hhmm(ini + dur)} />
              </div>
              <CampoFlutuante rotulo={cap(tt.profissional)} valor={barb?.nome ?? "—"} />
              {ag.encaixe && <p className="-mt-3 text-xs text-muted-foreground">Encaixe fora da grade</p>}

              <label className="flex cursor-pointer items-center gap-4">
                <button
                  type="button"
                  onClick={() => onExtra(ag.id, { solicitado: !extra.solicitado })}
                  className="grid h-14 w-14 place-items-center rounded-lg border border-border"
                  aria-pressed={!!extra.solicitado}
                >
                  <Heart className={`h-6 w-6 ${extra.solicitado ? "fill-destructive text-destructive" : ""}`} />
                </button>
                <span className="text-sm font-semibold">Profissional solicitado pelo cliente</span>
              </label>

              {/* Status */}
              <div>
                <p className="mb-2 text-sm text-muted-foreground">Alterar status</p>
                <div className="flex flex-wrap gap-2">
                  {ag.status === "pendente" && (
                    <Button variant="outline" size="sm" onClick={() => onStatus(ag, "confirmado", `${ag.cliente} confirmado`)}>
                      <Check className="mr-1 h-4 w-4" /> Confirmar
                    </Button>
                  )}
                  {ag.status !== "falta" && ag.status !== "cancelado" && (
                    <Button variant="outline" size="sm" onClick={() => onStatus(ag, "falta", `${ag.cliente} marcado como falta`)}>
                      <UserX className="mr-1 h-4 w-4" /> Não compareceu
                    </Button>
                  )}
                  {ag.status !== "cancelado" && (
                    <Button variant="outline" size="sm" className="text-destructive" onClick={() => onStatus(ag, "cancelado", `${ag.cliente} cancelado`)}>
                      <X className="mr-1 h-4 w-4" /> Cancelar
                    </Button>
                  )}
                </div>
              </div>

              {/* Pagamento */}
              {ag.status === "concluido" && (
                <div className="flex items-center gap-4 border-t border-border pt-5">
                  <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-muted">
                    <CreditCard className="h-6 w-6 text-muted-foreground" />
                  </span>
                  <div className="flex-1">
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold uppercase ${pago ? "bg-success/15 text-success" : "bg-warning/20 text-foreground"}`}>
                      {pago ? "Pago" : "Pagamento não informado"}
                    </span>
                    <select
                      aria-label="Forma de pagamento"
                      value={forma}
                      onChange={(e) => void salvarForma(e.target.value)}
                      className="mt-2 block h-9 w-full max-w-[200px] rounded-md border border-input bg-background px-2 text-sm"
                    >
                      <option value="">Forma de pagamento…</option>
                      {Object.entries(FORMAS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                  <p className="font-semibold">{brl(ag.total)}</p>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex gap-3">
                <Textarea
                  value={extra.nota ?? ""}
                  onChange={(e) => onExtra(ag.id, { nota: e.target.value })}
                  placeholder="Nota interna (visível apenas para a equipe neste aparelho)"
                  className="min-h-36 flex-1 rounded-xl"
                />
                <button
                  onClick={() => onExtra(ag.id, { favorito: !extra.favorito })}
                  aria-label="Favoritar"
                  aria-pressed={!!extra.favorito}
                  className="grid h-14 w-14 shrink-0 place-items-center rounded-lg border border-border"
                >
                  <Star className={`h-6 w-6 ${extra.favorito ? "fill-brand text-brand" : ""}`} />
                </button>
              </div>
              <Textarea value={mensagem} onChange={(e) => setMensagem(e.target.value)} placeholder="Mensagem para o cliente" className="min-h-36 rounded-xl" />
              <Button
                variant="outline"
                className="w-full"
                disabled={!mensagem.trim() || !ag.cliente_whatsapp}
                onClick={() => window.open(`https://wa.me/${telefoneCanonico(ag.cliente_whatsapp)}?text=${encodeURIComponent(mensagem)}`, "_blank", "noopener")}
              >
                <MessageCircle className="mr-2 h-4 w-4" /> Enviar pelo WhatsApp
              </Button>
            </div>
          )}
        </div>

        {/* Rodapé */}
        <div className="border-t border-border px-5 pb-5 pt-4">
          <div className="mb-4 flex items-end justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Total</p>
              <p className="font-display text-3xl font-bold">{brl(ag.total)}</p>
            </div>
            {ag.status !== "concluido" && (
              <div className="text-right">
                <p className="text-sm text-muted-foreground">A ser pago</p>
                <p className="font-display text-3xl font-bold">{brl(ag.status === "cancelado" ? 0 : ag.total)}</p>
              </div>
            )}
          </div>
          <div className="flex gap-3">
            <Button variant={ativo ? "outline" : "default"} className="h-12 flex-1 font-bold uppercase" onClick={() => onReservarNovamente(ag)}>
              <Plus className="mr-1 h-4 w-4" /> Reservar novamente
            </Button>
            {ativo && (
              <Button className="h-12 flex-1 font-bold uppercase" onClick={() => onStatus(ag, "concluido", `${ag.cliente} finalizado`)}>
                Checkout
              </Button>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
