import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { CalendarOff, Plus, Trash2 } from "lucide-react";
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
      { title: "Horários de atendimento — Barbrix" },
      {
        name: "description",
        content: "Expediente por profissional com pausas, folgas, passo da grade, antecedência e prazo de cancelamento.",
      },
      { property: "og:title", content: "Horários de atendimento — Barbrix" },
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
  const { barbeiros, barbeiroHorarios, salvarBarbeiroHorario, removerBarbeiroHorario } = useTenant();
  const [sel, setSel] = useState<string | null>(null);
  const atual = sel ?? barbeiros[0]?.id ?? null;
  const doBarbeiro = barbeiroHorarios.filter((h) => h.barbeiro_id === atual);

  return (
    <section>
      <h2 className="font-display text-lg font-semibold">Expediente por profissional</h2>
      <p className="text-sm text-muted-foreground">
        Adicione mais de um intervalo no mesmo dia para criar a pausa de almoço (ex.: 09:00–12:00 e 14:00–19:00).
      </p>
      {barbeiros.length === 0 ? (
        <p className="mt-4 rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          Cadastre um profissional em “Equipe” para configurar o expediente.
        </p>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap gap-2">
            {barbeiros.map((b) => {
              const vazio = !barbeiroHorarios.some((h) => h.barbeiro_id === b.id);
              return (
                <button
                  key={b.id}
                  onClick={() => setSel(b.id)}
                  className={`min-h-10 rounded-full border px-3.5 py-1.5 text-sm ${
                    atual === b.id ? "border-brand bg-brand-soft" : "border-border text-muted-foreground"
                  }`}
                >
                  {b.nome}
                  {vazio && " · sem expediente"}
                </button>
              );
            })}
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {DIAS_SEMANA.map((nomeDia, dia) => {
              const intervalos = doBarbeiro
                .filter((h) => h.dia_semana === dia)
                .sort((a, b) => a.inicio.localeCompare(b.inicio));
              return (
                <div key={nomeDia} className="rounded-2xl border border-border bg-card p-4">
                  <p className="font-display font-semibold">{nomeDia}</p>
                  {intervalos.length === 0 && <p className="mt-1 text-sm text-muted-foreground">Folga</p>}
                  <ul className="mt-2 space-y-1.5">
                    {intervalos.map((h) => (
                      <li key={h.id} className="flex items-center justify-between rounded-xl bg-muted px-3 py-1.5 text-sm">
                        {hm(h.inicio)} – {hm(h.fim)}
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label="Remover intervalo"
                          onClick={() => removerBarbeiroHorario(h.id).then(() => toast.success("Intervalo removido"))}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </li>
                    ))}
                  </ul>
                  <form
                    className="mt-3 flex items-center gap-2"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const f = new FormData(e.currentTarget);
                      const inicio = String(f.get("inicio"));
                      const fim = String(f.get("fim"));
                      if (!atual || fim <= inicio) return void toast.error("O fim precisa ser depois do início");
                      if (intervalos.some((h) => inicio < hm(h.fim) && fim > hm(h.inicio)))
                        return void toast.error("Esse intervalo se sobrepõe a outro do mesmo dia");
                      try {
                        await salvarBarbeiroHorario({ barbeiro_id: atual, dia_semana: dia, inicio, fim });
                        toast.success("Intervalo adicionado");
                      } catch {
                        toast.error("Não foi possível salvar");
                      }
                    }}
                  >
                    <Input name="inicio" type="time" defaultValue="09:00" className="h-9" aria-label="Início" />
                    <Input name="fim" type="time" defaultValue="18:00" className="h-9" aria-label="Fim" />
                    <Button type="submit" size="icon" variant="outline" aria-label="Adicionar intervalo">
                      <Plus className="h-4 w-4" />
                    </Button>
                  </form>
                </div>
              );
            })}
          </div>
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
