import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { CalendarOff, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/painel/page-header";
import { Campo, FormDialog } from "@/components/painel/form-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useTenant } from "@/lib/tenant";
import { DIAS_SEMANA, dataBR, hojeISO, type Horario } from "@/lib/tipos";

export const Route = createFileRoute("/painel/horarios")({
  head: () => ({
    meta: [
      { title: "Horários de atendimento — Barbrix" },
      {
        name: "description",
        content:
          "Defina os dias, horários de início e fim, intervalos entre atendimentos e bloqueie datas.",
      },
      { property: "og:title", content: "Horários de atendimento — Barbrix" },
      {
        property: "og:description",
        content: "Configure a disponibilidade da sua barbearia.",
      },
    ],
  }),
  component: Horarios,
});

function Horarios() {
  const {
    barbearia,
    horarios,
    bloqueios,
    salvarHorario,
    removerHorario,
    salvarBloqueio,
    removerBloqueio,
    carregando,
  } = useTenant();
  const [editando, setEditando] = useState<Horario | null>(null);
  const [aberto, setAberto] = useState(false);
  const [bloqueioAberto, setBloqueioAberto] = useState(false);

  const abrir = (h: Horario | null) => {
    setEditando(h);
    setAberto(true);
  };

  return (
    <>
      <PageHeader
        titulo="Horários de atendimento"
        sub="O que estiver aqui é exatamente o que o cliente vê na hora de agendar."
        acao={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="min-h-11 rounded-full" onClick={() => setBloqueioAberto(true)}>
              <CalendarOff className="mr-1.5 h-4 w-4" /> Bloquear data
            </Button>
            <Button className="min-h-11 rounded-full" onClick={() => abrir(null)}>
              <Plus className="mr-1.5 h-4 w-4" /> Novo horário
            </Button>
          </div>
        }
      />

      {!carregando && horarios.length === 0 && (
        <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          Nenhum horário configurado — a página de agendamento fica sem opções até você cadastrar.
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {horarios.map((h) => (
          <div
            key={h.id}
            className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-display font-semibold">{DIAS_SEMANA[h.dia_semana]}</p>
                <p className="text-sm text-muted-foreground">
                  {h.inicio} às {h.fim} · a cada {h.intervalo} min
                </p>
              </div>
              <Switch
                checked={h.ativo}
                aria-label="Ativo"
                onCheckedChange={(v) =>
                  salvarHorario({
                    id: h.id,
                    dia_semana: h.dia_semana,
                    inicio: h.inicio,
                    fim: h.fim,
                    intervalo: h.intervalo,
                    ativo: v,
                  }).then(() => toast.success(v ? "Dia ativado" : "Dia desativado"))
                }
              />
            </div>
            <div className="mt-4 flex gap-2">
              <Button variant="outline" className="min-h-11 flex-1 rounded-full" onClick={() => abrir(h)}>
                Editar
              </Button>
              <Button
                size="icon"
                variant="ghost"
                aria-label="Remover horário"
                onClick={() => {
                  removerHorario(h.id);
                  toast.success("Horário removido");
                }}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </div>
        ))}
      </div>

      <h2 className="mt-9 font-display text-lg font-semibold">Datas e horários bloqueados</h2>
      <p className="text-sm text-muted-foreground">Feriados, folgas ou um encaixe pessoal.</p>
      <ul className="mt-4 space-y-2">
        {bloqueios.length === 0 && (
          <li className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            Nenhum bloqueio cadastrado.
          </li>
        )}
        {bloqueios.map((b) => (
          <li
            key={b.id}
            className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4"
          >
            <div className="min-w-0 flex-1">
              <p className="font-medium">
                {dataBR(b.data)} {b.hora ? `· ${b.hora}` : "· dia inteiro"}
              </p>
              {b.motivo && <p className="truncate text-sm text-muted-foreground">{b.motivo}</p>}
            </div>
            <Button
              size="icon"
              variant="ghost"
              aria-label="Liberar"
              onClick={() => {
                removerBloqueio(b.id);
                toast.success("Bloqueio removido");
              }}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </li>
        ))}
      </ul>

      <FormDialog
        open={aberto}
        onOpenChange={setAberto}
        titulo={editando ? "Editar horário" : "Novo horário"}
        descricao="Vale para todas as semanas seguintes nesse dia."
        onSubmit={(f) => {
          salvarHorario({
            id: editando?.id,
            dia_semana: Number(f.get("dia") ?? 1),
            inicio: String(f.get("inicio") ?? "09:00"),
            fim: String(f.get("fim") ?? "18:00"),
            intervalo: Math.max(5, Number(f.get("intervalo") ?? 40)),
            ativo: true,
          })
            .then(() => toast.success("Horário salvo"))
            .catch((e) => toast.error(e.message));
          setAberto(false);
        }}
      >
        <Campo label="Dia da semana">
          <select
            name="dia"
            defaultValue={editando?.dia_semana ?? 1}
            className="h-11 w-full rounded-md border border-input bg-transparent px-3 text-sm"
          >
            {DIAS_SEMANA.map((d, i) => (
              <option key={d} value={i}>
                {d}
              </option>
            ))}
          </select>
        </Campo>
        <div className="grid gap-4 sm:grid-cols-3">
          <Campo label="Início">
            <Input className="min-h-11" name="inicio" type="time" defaultValue={editando?.inicio ?? "09:00"} required />
          </Campo>
          <Campo label="Fim">
            <Input className="min-h-11" name="fim" type="time" defaultValue={editando?.fim ?? "18:00"} required />
          </Campo>
          <Campo label="Intervalo (min)">
            <Input
              className="min-h-11"
              name="intervalo"
              type="number"
              min="5"
              step="5"
              defaultValue={editando?.intervalo ?? 40}
            />
          </Campo>
        </div>
      </FormDialog>

      <FormDialog
        open={bloqueioAberto}
        onOpenChange={setBloqueioAberto}
        titulo="Bloquear data ou horário"
        descricao="Deixe a hora em branco para bloquear o dia inteiro."
        onSubmit={(f) => {
          const hora = String(f.get("hora") ?? "");
          salvarBloqueio({
            data: String(f.get("data") ?? hojeISO(barbearia.fuso)),
            hora: hora || null,
            motivo: String(f.get("motivo") ?? ""),
          })
            .then(() => toast.success("Bloqueio criado"))
            .catch((e) => toast.error(e.message));
          setBloqueioAberto(false);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo label="Data">
            <Input className="min-h-11" name="data" type="date" defaultValue={hojeISO(barbearia.fuso)} required />
          </Campo>
          <Campo label="Hora (opcional)">
            <Input className="min-h-11" name="hora" type="time" />
          </Campo>
        </div>
        <Campo label="Motivo">
          <Input className="min-h-11" name="motivo" placeholder="Feriado, folga…" />
        </Campo>
      </FormDialog>
    </>
  );
}
