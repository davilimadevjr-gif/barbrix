import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Ban, Check, CheckCheck, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/painel/page-header";
import { StatusBadge } from "@/components/painel/status-badge";
import { Campo, FormDialog } from "@/components/painel/form-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { brl, dataBR, hojeISO } from "@/lib/tipos";
import { proximosDias, slotsDoDia } from "@/lib/agenda";
import { ERRO_HORARIO_OCUPADO, useTenant } from "@/lib/tenant";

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

function Agenda() {
  const {
    barbearia,
    agendamentos,
    barbeiros,
    servicos,
    horarios,
    bloqueios,
    criarAgendamento,
    atualizarStatus,
    removerAgendamento,
    salvarBloqueio,
    removerBloqueio,
  } = useTenant();
  const [visao, setVisao] = useState("dia");
  const [barbeiro, setBarbeiro] = useState("todos");
  const [dia, setDia] = useState(hojeISO(barbearia.fuso));
  const [novo, setNovo] = useState<{ hora: string } | null>(null);

  const lista = agendamentos.filter((a) => barbeiro === "todos" || a.barbeiro_id === barbeiro);
  const doDia = lista.filter((a) => a.data_hora.slice(0, 10) === dia);
  const ativos = doDia.filter((a) => a.status !== "cancelado");

  const slots = useMemo(
    () => slotsDoDia({ dataISO: dia, horarios, bloqueios, agendamentos: lista, fuso: barbearia.fuso }),
    [dia, horarios, bloqueios, lista],
  );

  const semana = useMemo(() => proximosDias(7, dia), [dia]);

  return (
    <>
      <PageHeader
        titulo="Agenda"
        sub={`${dataBR(dia)} · ${ativos.length} ${ativos.length === 1 ? "horário ocupado" : "horários ocupados"}`}
        acao={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              className="min-h-11 rounded-full"
              onClick={() => setNovo({ hora: "" })}
            >
              <Plus className="mr-1.5 h-4 w-4" /> Novo agendamento
            </Button>
            <Button
              variant="ghost"
              className="min-h-11 rounded-full"
              onClick={async () => {
                try {
                  await salvarBloqueio({ data: dia, hora: null, motivo: "Dia fechado" });
                  toast.success(`${dataBR(dia)} bloqueado`);
                } catch {
                  toast.error("Não foi possível bloquear o dia");
                }
              }}
            >
              <Ban className="mr-1.5 h-4 w-4" /> Fechar o dia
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
        <Input
          type="date"
          value={dia}
          onChange={(e) => setDia(e.target.value || hojeISO(barbearia.fuso))}
          className="h-11 w-44 rounded-full"
        />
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
        <DiaFechado
          dia={dia}
          bloqueioDoDia={bloqueios.find((b) => b.data === dia && !b.hora)}
          semHorarios={horarios.filter((h) => h.ativo).length === 0}
          slots={slots}
          onLiberarDia={async (id) => {
            await removerBloqueio(id);
            toast.success("Dia liberado");
          }}
        >
          <div className="space-y-3">
            {slots.map((s) => {
              const ag = doDia.find(
                (a) => a.data_hora.slice(11, 16) === s.hora && a.status !== "cancelado",
              );
              const srv = ag && servicos.find((x) => x.id === ag.servico_id);
              const brb = ag && barbeiros.find((x) => x.id === ag.barbeiro_id);
              const bloqueio = bloqueios.find((b) => b.data === dia && b.hora === s.hora);
              return (
                <div key={s.hora} className="flex items-center gap-3 md:gap-4">
                  <span className="w-12 shrink-0 text-sm text-muted-foreground md:w-14">
                    {s.hora}
                  </span>
                  {ag ? (
                    <div className="flex flex-1 flex-wrap items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-soft)]">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{ag.cliente}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {srv?.nome} · {brb?.nome} · {brl(ag.total)}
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
                  ) : bloqueio ? (
                    <div className="flex flex-1 items-center justify-between rounded-2xl border border-dashed border-border bg-muted/50 p-4 text-sm text-muted-foreground">
                      Bloqueado
                      <Button
                        size="sm"
                        variant="ghost"
                        className="rounded-full"
                        onClick={async () => {
                          await removerBloqueio(bloqueio.id);
                          toast.success("Horário liberado");
                        }}
                      >
                        Liberar
                      </Button>
                    </div>
                  ) : (
                    <div className="flex flex-1 items-center gap-2">
                      <button
                        onClick={() => setNovo({ hora: s.hora })}
                        className="flex-1 rounded-2xl border border-dashed border-border p-4 text-left text-sm text-muted-foreground transition-colors hover:border-brand hover:text-foreground"
                      >
                        Livre · toque para agendar
                      </button>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label="Bloquear horário"
                        onClick={async () => {
                          await salvarBloqueio({ data: dia, hora: s.hora, motivo: "" });
                          toast.success(`Horário ${s.hora} bloqueado`);
                        }}
                      >
                        <Ban className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </DiaFechado>
      ) : (
        <div className="overflow-x-auto">
          <div className="grid min-w-[720px] grid-cols-7 gap-3">
            {semana.map((d) => {
              const doDiaSemana = lista
                .filter((a) => a.data_hora.slice(0, 10) === d && a.status !== "cancelado")
                .sort((a, b) => a.data_hora.localeCompare(b.data_hora));
              return (
                <div key={d}>
                  <button
                    onClick={() => {
                      setDia(d);
                      setVisao("dia");
                    }}
                    className="mb-2 text-sm font-medium hover:text-brand"
                  >
                    {dataBR(d).slice(0, 5)}
                  </button>
                  <div className="space-y-2">
                    {doDiaSemana.length === 0 && (
                      <p className="text-xs text-muted-foreground">Sem agendamentos</p>
                    )}
                    {doDiaSemana.map((a) => (
                      <div key={a.id} className="rounded-xl border border-border bg-card p-3 text-xs">
                        <p className="font-medium">{a.data_hora.slice(11, 16)}</p>
                        <p className="truncate text-muted-foreground">{a.cliente}</p>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <FormDialog
        open={!!novo}
        onOpenChange={(v) => !v && setNovo(null)}
        titulo="Novo agendamento"
        descricao="Encaixe manual feito pela recepção."
        onSubmit={async (f) => {
          const servicoId = String(f.get("servico") ?? "");
          const srv = servicos.find((s) => s.id === servicoId);
          try {
            await criarAgendamento({
              cliente: String(f.get("cliente") ?? "").trim() || "Cliente",
              cliente_whatsapp: String(f.get("whatsapp") ?? ""),
              barbeiro_id: String(f.get("barbeiro") ?? barbeiros[0]?.id ?? ""),
              servico_id: servicoId,
              data_hora: `${dia}T${String(f.get("hora") ?? "09:00")}`,
              status: "confirmado",
              total: srv?.preco ?? 0,
            });
            setNovo(null);
            toast.success("Agendamento criado");
          } catch (e) {
            toast.error(e instanceof Error ? e.message : ERRO_HORARIO_OCUPADO);
          }
        }}
      >
        <Campo label="Cliente">
          <Input name="cliente" required placeholder="Nome do cliente" />
        </Campo>
        <Campo label="WhatsApp">
          <Input name="whatsapp" placeholder="(00) 00000-0000" />
        </Campo>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo label="Barbeiro">
            <select
              name="barbeiro"
              className="h-11 w-full rounded-md border border-input bg-transparent px-3 text-sm"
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
              className="h-11 w-full rounded-md border border-input bg-transparent px-3 text-sm"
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

function DiaFechado({
  dia,
  bloqueioDoDia,
  semHorarios,
  slots,
  onLiberarDia,
  children,
}: {
  dia: string;
  bloqueioDoDia: { id: string; motivo: string } | undefined;
  semHorarios: boolean;
  slots: unknown[];
  onLiberarDia: (id: string) => void;
  children: React.ReactNode;
}) {
  if (bloqueioDoDia) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-muted/40 p-8 text-center">
        <p className="font-medium">{dataBR(dia)} está fechado</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {bloqueioDoDia.motivo || "Nenhum cliente consegue agendar neste dia."}
        </p>
        <Button
          variant="outline"
          className="mt-4 min-h-11 rounded-full"
          onClick={() => onLiberarDia(bloqueioDoDia.id)}
        >
          Reabrir o dia
        </Button>
      </div>
    );
  }
  if (semHorarios || slots.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-muted/40 p-8 text-center text-sm text-muted-foreground">
        Nenhum horário de atendimento configurado para este dia. Ajuste em “Horários”.
      </div>
    );
  }
  return <>{children}</>;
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
      className={`min-h-10 rounded-full border px-3.5 py-1.5 text-sm transition-colors ${
        ativo
          ? "border-brand bg-brand-soft text-foreground"
          : "border-border text-muted-foreground hover:bg-muted"
      }`}
    >
      {children}
    </button>
  );
}
