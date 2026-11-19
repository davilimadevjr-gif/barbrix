import { createFileRoute } from "@tanstack/react-router";
import { ERRO_TELEFONE, telefoneValido } from "@/lib/telefone";
import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Ban, CalendarClock, Check, CheckCheck, GripVertical, Plus, X, UserX } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/painel/page-header";
import { StatusBadge } from "@/components/painel/status-badge";
import { Campo } from "@/components/painel/form-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useGradeDia, useHorariosLivres } from "@/lib/agenda-painel";
import {
  brl,
  dataBR,
  diasAPartirDe,
  hojeISO,
  localParaISO,
  somarDias,
  type Agendamento,
} from "@/lib/tipos";
import { ErroAgenda, useTenant } from "@/lib/tenant";

export const Route = createFileRoute("/painel/agenda")({
  head: () => ({
    meta: [
      { title: "Agenda — Barbrix" },
      {
        name: "description",
        content: "Visualize a agenda por dia ou semana, por barbeiro, remarque e faça encaixes.",
      },
      { property: "og:title", content: "Agenda — Barbrix" },
      { property: "og:description", content: "Agenda por dia, semana e barbeiro." },
    ],
  }),
  component: Agenda,
});

const ATIVOS = ["pendente", "confirmado", "concluido"];

function Agenda() {
  const {
    barbearia,
    agendamentos,
    barbeiros,
    servicos,
    folgas,
    bloqueios,
    atualizarStatus,
    remarcarAgendamento,
    salvarFolga,
    removerFolga,
  } = useTenant();
  const qc = useQueryClient();
  const fuso = barbearia.fuso;
  const [visao, setVisao] = useState("dia");
  const [barbeiro, setBarbeiro] = useState("todos");
  const [dia, setDia] = useState(hojeISO(fuso));
  const [novo, setNovo] = useState<{ hora: string; barbeiro: string | null } | null>(null);
  const [remarcar, setRemarcar] = useState<Agendamento | null>(null);
  const [arrastando, setArrastando] = useState<string | null>(null);

  const filtroBarbeiro = barbeiro === "todos" ? null : barbeiro;
  const { data: grade = [] } = useGradeDia(barbearia.id, dia, filtroBarbeiro);
  const atualizar = () => qc.invalidateQueries({ queryKey: ["grade", barbearia.id] });

  const lista = agendamentos.filter((a) => !filtroBarbeiro || a.barbeiro_id === filtroBarbeiro);
  const doDia = lista.filter((a) => a.data_hora.slice(0, 10) === dia && a.status !== "cancelado");

  const inicioDia = localParaISO(`${dia}T00:00`, fuso);
  const fimDia = localParaISO(`${somarDias(dia, 1)}T00:00`, fuso);
  const folgaDoDia = folgas.find((f) => !f.barbeiro_id && f.inicio <= inicioDia && f.fim >= fimDia);
  const bloqueioLegado = bloqueios.find((b) => b.data === dia && !b.hora);

  const linhas = useMemo(() => {
    const horas = new Set<string>([...grade.map((c) => c.horario), ...doDia.map((a) => a.data_hora.slice(11, 16))]);
    return [...horas].sort().map((h) => {
      const celulas = grade.filter((c) => c.horario === h);
      return {
        hora: h,
        ags: doDia.filter((a) => a.data_hora.slice(11, 16) === h),
        livres: celulas.filter((c) => c.livre).map((c) => c.barbeiro_id),
      };
    });
  }, [grade, doDia]);

  const semana = useMemo(() => diasAPartirDe(dia, 7), [dia]);
  const nomeBarbeiro = (id: string | null | undefined) => barbeiros.find((x) => x.id === id)?.nome ?? "—";

  const mover = async (a: Agendamento, dataHora: string, encaixe = false) => {
    try {
      await remarcarAgendamento(a.id, dataHora, encaixe);
      await atualizar();
      toast.success(`${a.cliente} remarcado para ${dataBR(dataHora)} ${dataHora.slice(11)}`);
      return true;
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Não foi possível remarcar";
      if (e instanceof ErroAgenda && e.codigo === "horario_indisponivel" && !encaixe) {
        toast.error(msg, {
          description: "Fora da grade ou sem espaço para a duração do serviço.",
          action: { label: "Encaixar mesmo assim", onClick: () => void mover(a, dataHora, true) },
        });
      } else toast.error(msg);
      return false;
    }
  };

  const status = async (a: Agendamento, s: Agendamento["status"], msg: string) => {
    try {
      await atualizarStatus(a.id, s);
      await atualizar();
      toast.success(msg);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível atualizar");
    }
  };

  return (
    <>
      <PageHeader
        titulo="Agenda"
        sub={`${dataBR(dia)} · ${doDia.length} ${doDia.length === 1 ? "agendamento" : "agendamentos"}`}
        acao={
          <div className="flex flex-wrap gap-2">
            <Button className="min-h-11 rounded-full" onClick={() => setNovo({ hora: "", barbeiro: filtroBarbeiro })}>
              <Plus className="mr-1.5 h-4 w-4" /> Novo agendamento
            </Button>
            {!folgaDoDia && (
              <Button
                variant="ghost"
                className="min-h-11 rounded-full"
                onClick={async () => {
                  try {
                    await salvarFolga({ barbeiro_id: null, inicio: inicioDia, fim: fimDia, motivo: "Dia fechado" });
                    await atualizar();
                    toast.success(`${dataBR(dia)} fechado para agendamentos`);
                  } catch {
                    toast.error("Não foi possível fechar o dia");
                  }
                }}
              >
                <Ban className="mr-1.5 h-4 w-4" /> Fechar o dia
              </Button>
            )}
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
          onChange={(e) => setDia(e.target.value || hojeISO(fuso))}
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
        folgaDoDia || bloqueioLegado ? (
          <div className="rounded-2xl border border-dashed border-border bg-muted/40 p-8 text-center">
            <p className="font-medium">{dataBR(dia)} está fechado</p>
            <p className="mt-1 text-sm text-muted-foreground">Nenhum cliente consegue agendar neste dia.</p>
            {folgaDoDia && (
              <Button
                variant="outline"
                className="mt-4 min-h-11 rounded-full"
                onClick={async () => {
                  await removerFolga(folgaDoDia.id);
                  await atualizar();
                  toast.success("Dia reaberto");
                }}
              >
                Reabrir o dia
              </Button>
            )}
          </div>
        ) : linhas.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-muted/40 p-8 text-center text-sm text-muted-foreground">
            Nenhum expediente configurado para este dia. Ajuste em “Horários”.
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">
              Arraste um agendamento até um horário livre para remarcar.
            </p>
            {linhas.map((l) => (
              <div
                key={l.hora}
                className="flex items-start gap-3 md:gap-4"
                onDragOver={(e) => {
                  if (arrastando) e.preventDefault();
                }}
                onDrop={async (e) => {
                  e.preventDefault();
                  const a = agendamentos.find((x) => x.id === arrastando);
                  setArrastando(null);
                  if (a && a.data_hora !== `${dia}T${l.hora}`) await mover(a, `${dia}T${l.hora}`);
                }}
              >
                <span className="w-12 shrink-0 pt-4 text-sm text-muted-foreground md:w-14">{l.hora}</span>
                <div className="flex flex-1 flex-col gap-2">
                  {l.ags.map((ag) => {
                    const srv = servicos.find((x) => x.id === ag.servico_id);
                    return (
                      <div
                        key={ag.id}
                        draggable
                        onDragStart={() => setArrastando(ag.id)}
                        onDragEnd={() => setArrastando(null)}
                        className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-soft)]"
                      >
                        <GripVertical className="hidden h-4 w-4 cursor-grab text-muted-foreground md:block" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium">
                            {ag.cliente}
                            {ag.encaixe && <span className="ml-2 text-xs text-muted-foreground">(encaixe)</span>}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {srv?.nome} · {nomeBarbeiro(ag.barbeiro_id)} · {brl(ag.total)}
                          </p>
                        </div>
                        <StatusBadge status={ag.status} />
                        {ag.status === "concluido" && (
                          <select
                            aria-label="Forma de pagamento"
                            className="h-9 rounded-md border border-input bg-background px-2 text-xs"
                            defaultValue={(ag as { forma_pagamento?: string | null }).forma_pagamento ?? ""}
                            onChange={async (e) => {
                              const { data, error } = await supabase.rpc("painel_forma_pagamento", { _id: ag.id, _forma: (e.target.value || null) as string });
                              const r = data as { ok?: boolean; erro?: string } | null;
                              if (error || !r?.ok) toast.error(r?.erro ?? "Não foi possível salvar.");
                              else toast.success("Forma de pagamento salva");
                            }}
                          >
                            <option value="">Pagamento?</option>
                            <option value="dinheiro">Dinheiro</option>
                            <option value="pix">Pix</option>
                            <option value="debito">Débito</option>
                            <option value="credito">Crédito</option>
                            <option value="outro">Outro</option>
                          </select>
                        )}
                        <div className="flex gap-1">
                          <Button size="icon" variant="ghost" aria-label="Confirmar" onClick={() => status(ag, "confirmado", `${ag.cliente} confirmado`)}>
                            <Check className="h-4 w-4" />
                          </Button>
                          <Button size="icon" variant="ghost" aria-label="Concluir" onClick={() => status(ag, "concluido", `${ag.cliente} concluído`)}>
                            <CheckCheck className="h-4 w-4" />
                          </Button>
                          <Button size="icon" variant="ghost" aria-label="Marcar falta" title="Cliente faltou" onClick={() => status(ag, "falta", `${ag.cliente} marcado como falta`)}>
                            <UserX className="h-4 w-4" />
                          </Button>
                          <Button size="icon" variant="ghost" aria-label="Remarcar" onClick={() => setRemarcar(ag)}>
                            <CalendarClock className="h-4 w-4" />
                          </Button>
                          <Button size="icon" variant="ghost" aria-label="Cancelar" onClick={() => status(ag, "cancelado", `${ag.cliente} cancelado`)}>
                            <X className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                  {l.livres.length > 0 && (
                    <button
                      onClick={() => setNovo({ hora: l.hora, barbeiro: filtroBarbeiro ?? l.livres[0] ?? null })}
                      className={`rounded-2xl border border-dashed p-4 text-left text-sm text-muted-foreground transition-colors hover:border-brand hover:text-foreground ${
                        arrastando ? "border-brand" : "border-border"
                      }`}
                    >
                      Livre
                      {!filtroBarbeiro && ` · ${l.livres.map(nomeBarbeiro).join(", ")}`} · toque para agendar
                    </button>
                  )}
                  {l.ags.length === 0 && l.livres.length === 0 && (
                    <div className="rounded-2xl border border-dashed border-border bg-muted/50 p-4 text-sm text-muted-foreground">
                      Ocupado ou em folga
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="overflow-x-auto">
          <div className="grid min-w-[720px] grid-cols-7 gap-3">
            {semana.map((d) => {
              const doDiaSemana = lista
                .filter((a) => a.data_hora.slice(0, 10) === d && ATIVOS.includes(a.status))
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
                    {doDiaSemana.length === 0 && <p className="text-xs text-muted-foreground">Sem agendamentos</p>}
                    {doDiaSemana.map((a) => (
                      <button
                        key={a.id}
                        onClick={() => setRemarcar(a)}
                        className="w-full rounded-xl border border-border bg-card p-3 text-left text-xs"
                      >
                        <p className="font-medium">{a.data_hora.slice(11, 16)}</p>
                        <p className="truncate text-muted-foreground">{a.cliente}</p>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {novo && (
        <NovoAgendamento
          dia={dia}
          hora={novo.hora}
          barbeiroInicial={novo.barbeiro}
          onFechar={() => setNovo(null)}
          onSalvo={atualizar}
        />
      )}
      {remarcar && (
        <RemarcarDialog
          ag={remarcar}
          onFechar={() => setRemarcar(null)}
          onConfirmar={async (dataHora, encaixe) => {
            if (await mover(remarcar, dataHora, encaixe)) setRemarcar(null);
          }}
        />
      )}
    </>
  );
}

function NovoAgendamento({
  dia: diaInicial,
  hora: horaInicial,
  barbeiroInicial,
  onFechar,
  onSalvo,
}: {
  dia: string;
  hora: string;
  barbeiroInicial: string | null;
  onFechar: () => void;
  onSalvo: () => void;
}) {
  const { barbearia, barbeiros, servicos, criarAgendamento } = useTenant();
  const [cliente, setCliente] = useState("");
  const [zap, setZap] = useState("");
  const [barbeiro, setBarbeiro] = useState<string>(barbeiroInicial ?? "qualquer");
  const [servico, setServico] = useState(servicos[0]?.id ?? "");
  const [dia, setDia] = useState(diaInicial);
  const [hora, setHora] = useState(horaInicial);
  const [encaixe, setEncaixe] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const { data: livres = [], isFetching } = useHorariosLivres(
    barbearia.id,
    servico,
    barbeiro === "qualquer" ? null : barbeiro,
    dia,
    !encaixe,
  );

  const salvar = async () => {
    if (!hora) return void toast.error("Escolha o horário");
    if (zap.trim() && !telefoneValido(zap)) return void toast.error(ERRO_TELEFONE);
    if (encaixe && barbeiro === "qualquer") return void toast.error("Escolha o barbeiro para o encaixe");
    setSalvando(true);
    try {
      await criarAgendamento({
        cliente: cliente.trim(),
        cliente_whatsapp: zap,
        barbeiro_id: barbeiro === "qualquer" ? null : barbeiro,
        servico_id: servico,
        data_hora: `${dia}T${hora}`,
        encaixe,
        status: "confirmado",
      });
      onSalvo();
      onFechar();
      toast.success("Agendamento criado");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível agendar");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Dialog open onOpenChange={(v) => !v && onFechar()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display">Novo agendamento</DialogTitle>
          <DialogDescription>Os horários vêm da agenda; o encaixe permite um horário fora da grade.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Campo label="Cliente">
            <Input value={cliente} onChange={(e) => setCliente(e.target.value)} placeholder="Nome do cliente" />
          </Campo>
          <Campo label="WhatsApp">
            <Input value={zap} onChange={(e) => setZap(e.target.value)} placeholder="(00) 00000-0000" />
          </Campo>
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo label="Barbeiro">
              <select
                value={barbeiro}
                onChange={(e) => {
                  setBarbeiro(e.target.value);
                  if (!encaixe) setHora("");
                }}
                className="h-11 w-full rounded-md border border-input bg-transparent px-3 text-sm"
              >
                <option value="qualquer">Qualquer disponível</option>
                {barbeiros.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.nome}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo label="Serviço">
              <select
                value={servico}
                onChange={(e) => {
                  setServico(e.target.value);
                  if (!encaixe) setHora("");
                }}
                className="h-11 w-full rounded-md border border-input bg-transparent px-3 text-sm"
              >
                {servicos.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nome} · {s.duracao} min · {brl(s.preco)}
                  </option>
                ))}
              </select>
            </Campo>
          </div>
          <Campo label="Dia">
            <Input type="date" value={dia} onChange={(e) => setDia(e.target.value || diaInicial)} />
          </Campo>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={encaixe} onCheckedChange={(v) => setEncaixe(v === true)} />
            Encaixe fora da grade (ainda não pode sobrepor outro horário do barbeiro)
          </label>
          {encaixe ? (
            <Campo label="Horário do encaixe">
              <Input type="time" value={hora} onChange={(e) => setHora(e.target.value)} />
            </Campo>
          ) : (
            <div>
              <p className="mb-2 text-sm font-medium">Horários livres</p>
              {isFetching && livres.length === 0 ? (
                <p className="text-sm text-muted-foreground">Buscando…</p>
              ) : livres.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhum horário livre para este serviço neste dia.</p>
              ) : (
                <div className="grid grid-cols-4 gap-2">
                  {livres.map((h) => (
                    <button
                      key={h}
                      type="button"
                      onClick={() => setHora(h)}
                      className={`min-h-10 rounded-xl border text-sm ${
                        hora === h ? "border-brand bg-brand text-brand-foreground" : "border-border"
                      }`}
                    >
                      {h}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" className="rounded-full" onClick={onFechar}>
            Cancelar
          </Button>
          <Button className="rounded-full" disabled={salvando || cliente.trim().length < 2 || !servico} onClick={salvar}>
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RemarcarDialog({
  ag,
  onFechar,
  onConfirmar,
}: {
  ag: Agendamento;
  onFechar: () => void;
  onConfirmar: (dataHora: string, encaixe: boolean) => Promise<void>;
}) {
  const { barbearia } = useTenant();
  const [dia, setDia] = useState(ag.data_hora.slice(0, 10));
  const [hora, setHora] = useState("");
  const [encaixe, setEncaixe] = useState(false);
  const { data: livres = [], isFetching } = useHorariosLivres(barbearia.id, ag.servico_id, ag.barbeiro_id, dia, !encaixe);
  return (
    <Dialog open onOpenChange={(v) => !v && onFechar()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display">Remarcar {ag.cliente}</DialogTitle>
          <DialogDescription>
            Atual: {dataBR(ag.data_hora)} às {ag.data_hora.slice(11, 16)}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Campo label="Novo dia">
            <Input type="date" value={dia} onChange={(e) => setDia(e.target.value || dia)} />
          </Campo>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={encaixe} onCheckedChange={(v) => setEncaixe(v === true)} />
            Encaixe fora da grade
          </label>
          {encaixe ? (
            <Input type="time" value={hora} onChange={(e) => setHora(e.target.value)} />
          ) : isFetching && livres.length === 0 ? (
            <p className="text-sm text-muted-foreground">Buscando…</p>
          ) : livres.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum horário livre neste dia.</p>
          ) : (
            <div className="grid grid-cols-4 gap-2">
              {livres.map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => setHora(h)}
                  className={`min-h-10 rounded-xl border text-sm ${
                    hora === h ? "border-brand bg-brand text-brand-foreground" : "border-border"
                  }`}
                >
                  {h}
                </button>
              ))}
            </div>
          )}
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" className="rounded-full" onClick={onFechar}>
            Voltar
          </Button>
          <Button className="rounded-full" disabled={!hora} onClick={() => onConfirmar(`${dia}T${hora}`, encaixe)}>
            Remarcar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Chip({ ativo, onClick, children }: { ativo: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`min-h-10 rounded-full border px-3.5 py-1.5 text-sm transition-colors ${
        ativo ? "border-brand bg-brand-soft text-foreground" : "border-border text-muted-foreground hover:bg-muted"
      }`}
    >
      {children}
    </button>
  );
}
