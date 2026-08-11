import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Ban, Check, X } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/painel/page-header";
import { StatusBadge } from "@/components/painel/status-badge";
import { Button } from "@/components/ui/button";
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

function Agenda() {
  const { agendamentos, barbeiros, servicos } = useTenant();
  const [visao, setVisao] = useState("dia");
  const [barbeiro, setBarbeiro] = useState("todos");

  const lista = agendamentos.filter(
    (a) => barbeiro === "todos" || a.barbeiro_id === barbeiro,
  );

  return (
    <>
      <PageHeader
        titulo="Agenda"
        sub="Quarta, 12 de agosto · 5 horários ocupados"
        acao={
          <Button
            variant="outline"
            className="rounded-full"
            onClick={() => toast.success("Horário bloqueado (mock)")}
          >
            <Ban className="mr-1.5 h-4 w-4" /> Bloquear horário
          </Button>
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
            return (
              <div key={h} className="flex items-center gap-4">
                <span className="w-14 text-sm text-muted-foreground">{h}</span>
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
                        onClick={() => toast.success(`${ag.cliente} confirmado`)}
                      >
                        <Check className="h-4 w-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label="Cancelar"
                        onClick={() => toast(`${ag.cliente} cancelado`)}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex-1 rounded-2xl border border-dashed border-border p-4 text-sm text-muted-foreground">
                    Livre
                  </div>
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
                  {lista.slice(0, ((di % 3) + 1)).map((a) => (
                    <div
                      key={a.id + d}
                      className="rounded-xl border border-border bg-card p-3 text-xs"
                    >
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