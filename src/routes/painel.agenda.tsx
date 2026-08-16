import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Ban, Check, CheckCheck, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/painel/page-header";
import { StatusBadge } from "@/components/painel/status-badge";
import { Campo, FormDialog } from "@/components/painel/form-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { brl } from "@/lib/mock-data";
import { useTenant } from "@/lib/tenant";

export const Route = createFileRoute("/painel/agenda")({
  head: () => ({
    meta: [
      { title: "Agenda — Barbrix" },
      {
        name: "description",
        content: "Visualize a agenda por dia ou semana, por barbeiro, e bloqueie horários.",
      },
      { property: "og:title", content: "Agenda — Barbrix" },
      { property: "og:description", content: "Agenda por dia, semana e barbeiro." },
    ],
  }),
  component: Agenda,
});

const horas = ["09:00", "10:00", "11:30", "13:00", "14:00", "16:00", "17:30", "18:30"];
const dias = ["Seg 10", "Ter 11", "Qua 12", "Qui 13", "Sex 14", "Sáb 15"];
const DIA = "2026-08-12";

function Agenda() {
  const {
    agendamentos,
    barbeiros,
    servicos,
    criarAgendamento,
    atualizarStatus,
    removerAgendamento,
  } = useTenant();
  const [visao, setVisao] = useState("dia");
  const [barbeiro, setBarbeiro] = useState("todos");
  const [novo, setNovo] = useState<{ hora: string } | null>(null);
  const [bloqueados, setBloqueados] = useState<string[]>([]);

  const lista = agendamentos.filter((a) => barbeiro === "todos" || a.barbeiro_id === barbeiro);
  const ativos = lista.filter((a) => a.status !== "cancelado");

  return (
    <>
      <PageHeader
        titulo="Agenda"
        sub={`Quarta, 12 de agosto · ${ativos.length} horários ocupados`}
        acao={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="rounded-full" onClick={() => setNovo({ hora: "" })}>
              <Plus className="mr-1.5 h-4 w-4" /> Novo agendamento
            </Button>
            <Button
              variant="ghost"
              className="rounded-full"
              onClick={() => {
                const livre = horas.find(
                  (h) =>
                    !bloqueados.includes(h) &&
                    !lista.some((a) => a.data_hora.slice(11, 16) === h),
                );
                if (!livre) {
                  toast("Nenhum horário livre para bloquear");
                  return;
                }
                setBloqueados((b) => [...b, livre]);
                toast.success(`Horário ${livre} bloqueado`);
              }}
            >
              <Ban className="mr-1.5 h-4 w-4" /> Bloquear horário
            </Button>
          </div>
        }
      />

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Tabs value={visao} onValueChange={setVisao}>
          <TabsList>
            <TabsTrigger value="dia">Dia</TabsTrigger>
            <TabsTrigger value="semana">Semana</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="flex flex-wrap gap-2">
          <Chip ativo={barbeiro === "todos"} onClick={() => setBarbeiro("todos")}>
            Todos
          </Chip>
          {barbeiros.map((b) => (
            <Chip key={b.id} ativo={barbeiro === b.id} onClick={() => setBarbeiro(b.id)}>
              {b.nome}
            </Chip>
          ))}
        </div>
      </div>

      {visao === "dia" ? (
        <div className="space-y-3">
          {horas.map((h) => {
            const ag = lista.find((a) => a.data_hora.slice(11, 16) === h);
            const s = ag && servicos.find((x) => x.id === ag.servico_id);
            const b = ag && barbeiros.find((x) => x.id === ag.barbeiro_id);
            const bloqueado = bloqueados.includes(h);
            return (
              <div key={h} className="flex items-center gap-4">
                <span className="w-14 shrink-0 text-sm text-muted-foreground">{h}</span>
                {ag ? (
                  <div className="flex flex-1 flex-wrap items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-soft)]">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{ag.cliente}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {s?.nome} · {b?.nome} · {brl(ag.total)}
                      </p>
                    </div>
                    <StatusBadge status={ag.status} />
                    <div className="flex gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label="Confirmar"
                        onClick={() => {
                          atualizarStatus(ag.id, "confirmado");
                          toast.success(`${ag.cliente} confirmado`);
                        }}
                      >
                        <Check className="h-4 w-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label="Concluir"
                        onClick={() => {
                          atualizarStatus(ag.id, "concluido");
                          toast.success(`${ag.cliente} concluído`);
                        }}
                      >
                        <CheckCheck className="h-4 w-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label="Cancelar"
                        onClick={() => {
                          atualizarStatus(ag.id, "cancelado");
                          toast(`${ag.cliente} cancelado`);
                        }}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label="Excluir"
                        onClick={() => {
                          removerAgendamento(ag.id);
                          toast("Agendamento removido");
                        }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ) : bloqueado ? (
                  <div className="flex flex-1 items-center justify-between rounded-2xl border border-dashed border-border bg-muted/50 p-4 text-sm text-muted-foreground">
                    Bloqueado
                    <Button
                      size="sm"
                      variant="ghost"
                      className="rounded-full"
                      onClick={() => setBloqueados((bs) => bs.filter((x) => x !== h))}
                    >
                      Liberar
                    </Button>
                  </div>
                ) : (
                  <button
                    onClick={() => setNovo({ hora: h })}
                    className="flex-1 rounded-2xl border border-dashed border-border p-4 text-left text-sm text-muted-foreground transition-colors hover:border-brand hover:text-foreground"
                  >
                    Livre · clique para agendar
                  </button>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <div className="grid min-w-[720px] grid-cols-6 gap-3">
            {dias.map((d, di) => (
              <div key={d}>
                <p className="mb-2 text-sm font-medium">{d}</p>
                <div className="space-y-2">
                  {lista.slice(0, (di % 3) + 1).map((a) => (
                    <div key={a.id + d} className="rounded-xl border border-border bg-card p-3 text-xs">
                      <p className="font-medium">{a.data_hora.slice(11, 16)}</p>
                      <p className="truncate text-muted-foreground">{a.cliente}</p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <FormDialog
        open={!!novo}
        onOpenChange={(v) => !v && setNovo(null)}
        titulo="Novo agendamento"
        descricao="Encaixe manual feito pela recepção."
        onSubmit={(f) => {
          const servicoId = String(f.get("servico") ?? "");
          const srv = servicos.find((s) => s.id === servicoId);
          criarAgendamento({
            cliente: String(f.get("cliente") ?? "").trim() || "Cliente",
            barbeiro_id: String(f.get("barbeiro") ?? barbeiros[0]?.id ?? ""),
            servico_id: servicoId,
            data_hora: `${DIA}T${String(f.get("hora") ?? "09:00")}`,
            status: "confirmado",
            total: srv?.preco ?? 0,
          });
          setNovo(null);
          toast.success("Agendamento criado");
        }}
      >
        <Campo label="Cliente">
          <Input name="cliente" required placeholder="Nome do cliente" />
        </Campo>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo label="Barbeiro">
            <select
              name="barbeiro"
              className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
            >
              {barbeiros.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.nome}
                </option>
              ))}
            </select>
          </Campo>
          <Campo label="Serviço">
            <select
              name="servico"
              className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
            >
              {servicos.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nome} · {brl(s.preco)}
                </option>
              ))}
            </select>
          </Campo>
        </div>
        <Campo label="Horário">
          <Input name="hora" type="time" defaultValue={novo?.hora || "09:00"} required />
        </Campo>
      </FormDialog>
    </>
  );
}

function Chip({
  ativo,
  onClick,
  children,
}: {
  ativo: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`rounded-full border px-3.5 py-1.5 text-sm transition-colors ${
        ativo
          ? "border-brand bg-brand-soft text-foreground"
          : "border-border text-muted-foreground hover:bg-muted"
      }`}
    >
      {children}
    </button>
  );
}
