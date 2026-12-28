import { createFileRoute } from "@tanstack/react-router";
import { ERRO_TELEFONE, telefoneValido } from "@/lib/telefone";
import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronLeft, ChevronRight, PanelLeftClose, PanelLeftOpen, Plus, Search, Settings } from "lucide-react";
import { toast } from "sonner";
import { Campo } from "@/components/painel/form-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useGradeDia, useHorariosLivres } from "@/lib/agenda-painel";
import { useOpcoesServicos } from "@/lib/opcoes-servicos";
import { resumoPedido, type ItemPedido } from "@/lib/itens";
import { SelecaoServicos } from "@/components/selecao-servicos";
import {
  agoraNoFuso,
  brl,
  dataBR,
  diasAPartirDe,
  diaDaSemana,
  hojeISO,
  localParaISO,
  somarDias,
  type Agendamento,
} from "@/lib/tipos";
import { ErroAgenda, useTenant, useTermos } from "@/lib/tenant";
import { cap } from "@/lib/segmentos";
import {
  ConfigAgenda,
  DESTAQUES_VAZIO,
  DetalheAgendamento,
  GradeAgenda,
  LateralAgenda,
  duracaoAg,
  hhmm,
  minutos,
  rotuloDia,
  useExtrasLocais,
  usePrefsAgenda,
  type ColunaGrade,
  type AcaoSlot,
  type Destaques,
} from "@/components/painel/agenda/agenda-visual";
import { BuscaCliente, CartaoCliente, PainelBloqueio, PainelFolga, PainelLateral } from "@/components/painel/agenda/paineis-agenda";

export const Route = createFileRoute("/painel/agenda")({
  head: () => ({
    meta: [
      { title: "Agenda — Marrqá" },
      {
        name: "description",
        content: "Visualize a agenda por dia ou semana, por profissional, remarque e faça encaixes.",
      },
      { property: "og:title", content: "Agenda — Marrqá" },
      { property: "og:description", content: "Agenda por dia, semana e profissional." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Agenda,
});

const ATIVOS = ["pendente", "confirmado", "concluido", "falta"];

interface NovoEstado {
  dia: string;
  hora: string;
  barbeiro: string | null;
  cliente?: string;
  zap?: string;
  servico?: string;
}

function Agenda() {
  const { barbearia, agendamentos, barbeiros, servicos, folgas, bloqueios, atualizarStatus, remarcarAgendamento, salvarFolga, removerFolga } =
    useTenant();
  const qc = useQueryClient();
  const fuso = barbearia.fuso;
  const passo = barbearia.passo_grade ?? 30;
  const [prefs, setPrefs] = usePrefsAgenda();
  const [extras, salvarExtra] = useExtrasLocais();
  const [visao, setVisao] = useState<"dia" | "semana">("dia");
  const [dia, setDia] = useState(hojeISO(fuso));
  const [selecionados, setSelecionados] = useState<string[]>([]);
  const [destaques, setDestaques] = useState<Destaques>(DESTAQUES_VAZIO);
  const [busca, setBusca] = useState("");
  const [config, setConfig] = useState(false);
  const [lateralMobile, setLateralMobile] = useState(false);
  const [aberto, setAberto] = useState<string | null>(null);
  const [novo, setNovo] = useState<NovoEstado | null>(null);
  const [revelarId, setRevelarId] = useState<string | null>(null);
  const [remarcar, setRemarcar] = useState<Agendamento | null>(null);
  const [agora, setAgora] = useState(() => agoraNoFuso(fuso));
  const [painel, setPainel] = useState<{ tipo: Exclude<AcaoSlot, "agendamento">; dia: string; hora: string; barbeiro: string | null } | null>(null);

  // Linha do "agora": atualiza na virada de cada minuto.
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const tick = () => {
      setAgora(agoraNoFuso(fuso));
      t = setTimeout(tick, 60_000 - (Date.now() % 60_000) + 50);
    };
    tick();
    return () => clearTimeout(t);
  }, [fuso]);
  useEffect(() => {
    if (selecionados.length === 0 && barbeiros.length) setSelecionados(barbeiros.map((b) => b.id));
  }, [barbeiros]); // eslint-disable-line react-hooks/exhaustive-deps

  const { data: grade = [] } = useGradeDia(barbearia.id, dia, null);
  const atualizar = () => qc.invalidateQueries({ queryKey: ["grade", barbearia.id] });

  const visiveis = barbeiros.filter((b) => selecionados.includes(b.id));
  const termo = busca.trim().toLowerCase();
  const lista = agendamentos.filter(
    (a) => ATIVOS.includes(a.status) && selecionados.includes(a.barbeiro_id) && (!termo || a.cliente.toLowerCase().includes(termo) || (a.cliente_whatsapp ?? "").includes(termo)),
  );
  const doDia = lista.filter((a) => a.data_hora.slice(0, 10) === dia);
  const semana = useMemo(() => {
    const seg = somarDias(dia, -((diaDaSemana(dia) + 6) % 7));
    return diasAPartirDe(seg, 7);
  }, [dia]);

  const inicioDia = localParaISO(`${dia}T00:00`, fuso);
  const fimDia = localParaISO(`${somarDias(dia, 1)}T00:00`, fuso);
  const folgaDoDia = folgas.find((f) => !f.barbeiro_id && f.inicio <= inicioDia && f.fim >= fimDia);
  const fechado = !!folgaDoDia || !!bloqueios.find((b) => b.data === dia && !b.hora);

  const expediente = useMemo(() => {
    const m = new Map<string, Set<string>>();
    for (const c of grade) {
      if (!m.has(c.barbeiro_id)) m.set(c.barbeiro_id, new Set());
      m.get(c.barbeiro_id)!.add(c.horario);
    }
    return m;
  }, [grade]);
  const faixa = (id: string) => {
    const hs = [...(expediente.get(id) ?? [])].sort();
    return hs.length ? `${hs[0]}-${hhmm(minutos(hs[hs.length - 1]!) + passo)}` : "Sem expediente";
  };

  const agsGrade = visao === "dia" ? doDia : lista.filter((a) => semana.includes(a.data_hora.slice(0, 10)));
  const [inicioMin, fimMin] = useMemo(() => {
    const ms = grade.map((c) => minutos(c.horario));
    let ini = ms.length ? Math.min(...ms) : 8 * 60;
    let fim = ms.length ? Math.max(...ms) + passo : 20 * 60;
    for (const a of agsGrade) {
      const i = minutos(a.data_hora.slice(11, 16));
      ini = Math.min(ini, i);
      fim = Math.max(fim, i + duracaoAg(a, servicos, passo));
    }
    return [Math.floor(ini / 60) * 60, Math.ceil(fim / 60) * 60];
  }, [grade, agsGrade, passo, servicos]);

  const blocosDe = (d: string, barbeiroId: string | null) => {
    const ini = localParaISO(`${d}T00:00`, fuso), fim = localParaISO(`${somarDias(d, 1)}T00:00`, fuso);
    return folgas
      .filter((f) => (barbeiroId ? f.barbeiro_id === barbeiroId : !f.barbeiro_id) && f.inicio < fim && f.fim > ini)
      .filter((f) => f.barbeiro_id || !(f.inicio <= ini && f.fim >= fim))
      .map((f) => {
        const a = agoraNoFuso(fuso, new Date(f.inicio)), b = agoraNoFuso(fuso, new Date(f.fim));
        return { id: f.id, motivo: f.motivo, de: a.dataISO < d ? 0 : a.minutos, ate: b.dataISO > d ? 24 * 60 : b.minutos };
      });
  };

  const colunas: ColunaGrade[] =
    visao === "dia"
      ? visiveis.map((b) => ({
          chave: b.id,
          titulo: b.nome,
          sub: fechado ? "Dia fechado" : faixa(b.id),
          avatar: b.foto || undefined,
          dia,
          barbeiroId: b.id,
          ags: doDia.filter((a) => a.barbeiro_id === b.id),
          expediente: fechado ? new Set<string>() : (expediente.get(b.id) ?? new Set<string>()),
          blocos: [...blocosDe(dia, b.id), ...blocosDe(dia, null)],
        }))
      : semana.map((d) => ({
          chave: d,
          titulo: rotuloDia(d),
          sub: `${lista.filter((a) => a.data_hora.slice(0, 10) === d).length} agendamento(s)`,
          dia: d,
          barbeiroId: null,
          ags: lista.filter((a) => a.data_hora.slice(0, 10) === d),
          onTitulo: () => {
            setDia(d);
            setVisao("dia");
          },
        }));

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
      if (s === "cancelado") setAberto(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível atualizar");
    }
  };

  const fecharDia = async () => {
    try {
      await salvarFolga({ barbeiro_id: null, inicio: inicioDia, fim: fimDia, motivo: "Dia fechado" });
      await atualizar();
      toast.success(`${dataBR(dia)} fechado para agendamentos`);
    } catch {
      toast.error("Não foi possível fechar o dia");
    }
  };

  const agAberto = agendamentos.find((a) => a.id === aberto) ?? null;
  const faixaGeral = colunas.length && visao === "dia" ? `${hhmm(inicioMin)} - ${hhmm(fimMin)}` : `${rotuloDia(semana[0]!)} – ${rotuloDia(semana[6]!)}`;
  const andar = (n: number) => setDia(somarDias(dia, visao === "dia" ? n : n * 7));

  const lateral = (
    <LateralAgenda
      dia={dia}
      onDia={(d) => {
        setDia(d);
        setLateralMobile(false);
      }}
      barbeiros={barbeiros}
      selecionados={selecionados}
      onSelecionados={(ids) => {
        setSelecionados(ids);
        setLateralMobile(false);
      }}
      trabalhando={new Set(expediente.keys())}
      destaques={destaques}
      onDestaques={(d) => {
        setDestaques(d);
        setLateralMobile(false);
      }}
      fechado={fechado}
      onFecharDia={fecharDia}
      onReabrirDia={
        folgaDoDia
          ? async () => {
              await removerFolga(folgaDoDia.id);
              await atualizar();
              toast.success("Dia reaberto");
            }
          : undefined
      }
    />
  );

  return (
    <>
      <h1 className="sr-only">Agenda</h1>
      {/* Barra superior */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          className="h-11 w-11"
          aria-label="Mostrar ou ocultar painel lateral"
          onClick={() => {
            if (window.matchMedia("(min-width: 1024px)").matches) setPrefs({ lateral: !prefs.lateral });
            else setLateralMobile(true);
          }}
        >
          {prefs.lateral ? <PanelLeftClose className="h-6 w-6" /> : <PanelLeftOpen className="h-6 w-6" />}
        </Button>
        <select
          aria-label="Visualização"
          value={visao}
          onChange={(e) => setVisao(e.target.value as "dia" | "semana")}
          className="h-11 w-28 rounded-full border border-input bg-card px-4 text-sm font-semibold sm:w-36"
        >
          <option value="dia">Dia</option>
          <option value="semana">Semana</option>
        </select>
        <Button variant="outline" className="h-11" onClick={() => setDia(hojeISO(fuso))}>
          Hoje
        </Button>

        <div className="order-last flex w-full items-center justify-center gap-1.5 md:order-none md:mx-auto md:w-auto">
          <Button variant="outline" size="icon" className="shrink-0" aria-label="Anterior" onClick={() => andar(-1)}>
            <ChevronLeft className="h-5 w-5" />
          </Button>
          <Popover>
            <PopoverTrigger asChild>
              <button className="flex h-11 min-w-0 flex-1 items-center justify-center gap-3 rounded-full border border-input bg-card px-4 text-sm hover:bg-accent md:min-w-48">
                <span className="text-center leading-tight">
                  <span className="block font-semibold">{rotuloDia(dia)}</span>
                  <span className="block text-xs text-muted-foreground">{faixaGeral}</span>
                </span>
                <ChevronDown className="h-4 w-4 text-muted-foreground" />
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="center">
              <Calendar
                mode="single"
                weekStartsOn={1}
                selected={new Date(`${dia}T12:00:00`)}
                defaultMonth={new Date(`${dia}T12:00:00`)}
                onSelect={(d) => d && setDia(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`)}
              />
            </PopoverContent>
          </Popover>
          <Button variant="outline" size="icon" className="shrink-0" aria-label="Próximo" onClick={() => andar(1)}>
            <ChevronRight className="h-5 w-5" />
          </Button>
        </div>

        <div className="ml-auto flex items-center gap-1 md:ml-0">
          <Button variant="ghost" size="icon" className="h-11 w-11" aria-label="Configurações do calendário" onClick={() => setConfig(true)}>
            <Settings className="h-6 w-6" />
          </Button>
          <div className="relative hidden sm:block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar cliente" className="h-11 w-48 pl-9" />
          </div>
        </div>
      </div>
      <div className="relative mb-3 sm:hidden">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar cliente" className="h-11 pl-9" />
      </div>

      <div className="flex gap-4">
        {prefs.lateral && <aside className="hidden w-64 shrink-0 border-r border-border lg:block">{lateral}</aside>}
        <div className="min-w-0 flex-1">
          {fechado && visao === "dia" && (
            <p className="mb-3 rounded-xl border border-dashed border-border bg-muted/40 px-4 py-3 text-sm">
              <b>{dataBR(dia)} está fechado.</b> Nenhum cliente consegue agendar neste dia.
            </p>
          )}
          {colunas.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-muted/40 p-8 text-center text-sm text-muted-foreground">
              Selecione ao menos um profissional no painel lateral.
            </div>
          ) : (
            <GradeAgenda
              colunas={colunas}
              inicioMin={inicioMin}
              fimMin={fimMin}
              passo={passo}
              servicos={servicos}
              prefs={prefs}
              agoraMin={agora.minutos}
              diaHoje={agora.dataISO}
              extras={extras}
              destaques={destaques}
              revelarId={revelarId}
              onAbrir={(a) => setAberto(a.id)}
              onNovo={(d, hora, b) => setNovo({ dia: d, hora, barbeiro: b })}
              onAcao={(acao, d, hora, b) => (acao === "agendamento" ? setNovo({ dia: d, hora, barbeiro: b }) : setPainel({ tipo: acao, dia: d, hora, barbeiro: b }))}
              onBloco={async (id, motivo) => {
                if (!window.confirm(`Remover "${motivo || "bloqueio"}" da agenda?`)) return;
                try { await removerFolga(id); await atualizar(); toast.success("Removido da agenda"); } catch { toast.error("Não foi possível remover"); }
              }}
              onSoltar={(a, d, hora) => {
                if (a.data_hora !== `${d}T${hora}`) void mover(a, `${d}T${hora}`);
              }}
            />
          )}
          <p className="mt-2 text-xs text-muted-foreground">Toque num espaço vazio para agendar, bloquear um horário ou dar folga; arraste um agendamento para remarcar.</p>
        </div>
      </div>

      <Button
        size="icon"
        aria-label="Novo agendamento"
        className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 z-50 md:bottom-6 md:right-6 h-14 w-14 rounded-full shadow-[var(--shadow-lift)] [&_svg]:size-6"
        onClick={() => setNovo({ dia, hora: "", barbeiro: visao === "dia" && visiveis.length === 1 ? visiveis[0]!.id : null })}
      >
        <Plus className="h-7 w-7" />
      </Button>

      <Sheet open={lateralMobile} onOpenChange={setLateralMobile}>
        <SheetContent side="left" className="w-[300px] overflow-y-auto p-0 pt-10">
          <SheetTitle className="sr-only">Filtros da agenda</SheetTitle>
          {lateral}
        </SheetContent>
      </Sheet>

      <ConfigAgenda aberto={config} onFechar={() => setConfig(false)} prefs={prefs} onPrefs={setPrefs} />

      <DetalheAgendamento
        ag={agAberto}
        servicos={servicos}
        barbeiros={barbeiros}
        passo={passo}
        extras={extras}
        onExtra={salvarExtra}
        onFechar={() => setAberto(null)}
        onStatus={status}
        onRemarcar={(a) => setRemarcar(a)}
        onReservarNovamente={(a) => {
          setAberto(null);
          setNovo({ dia, hora: "", barbeiro: a.barbeiro_id, cliente: a.cliente, zap: a.cliente_whatsapp ?? "", servico: a.servico_id });
        }}
      />

      {novo && (
        <NovoAgendamento
          dia={novo.dia}
          hora={novo.hora}
          barbeiroInicial={novo.barbeiro}
          clienteInicial={novo.cliente}
          zapInicial={novo.zap}
          servicoInicial={novo.servico}
          onFechar={() => setNovo(null)}
          onSalvo={async (id, data, profissional) => {
            await atualizar();
            if (!window.matchMedia("(max-width: 639px)").matches) return;
            setDia(data);
            setBusca("");
            if (profissional) setSelecionados((atuais) => atuais.includes(profissional) ? atuais : [...atuais, profissional]);
            setRevelarId(id ?? null);
          }}
        />
      )}
      {painel?.tipo === "bloqueio" && (
        <PainelBloqueio dia={painel.dia} hora={painel.hora} barbeiro={painel.barbeiro} passo={passo} onFechar={() => setPainel(null)} onSalvo={atualizar} />
      )}
      {painel?.tipo === "folga" && <PainelFolga dia={painel.dia} barbeiro={painel.barbeiro} onFechar={() => setPainel(null)} onSalvo={atualizar} />}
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
  clienteInicial,
  zapInicial,
  servicoInicial,
  onFechar,
  onSalvo,
}: {
  dia: string;
  hora: string;
  barbeiroInicial: string | null;
  clienteInicial?: string | undefined;
  zapInicial?: string | undefined;
  servicoInicial?: string | undefined;
  onFechar: () => void;
  onSalvo: (id: string | undefined, dia: string, profissional: string | undefined) => Promise<void>;
}) {
  const { barbearia, barbeiros, servicos, barbeiroServicos, criarAgendamento } = useTenant();
  const tt = useTermos();
  const [cliente, setCliente] = useState(clienteInicial ?? "");
  const [zap, setZap] = useState(zapInicial ?? "");
  const [barbeiro, setBarbeiro] = useState<string>(barbeiroInicial ?? "qualquer");
  const extras = useOpcoesServicos(barbearia.id, servicos);
  const ofertados = extras.servicos.filter((s) => s.ativo !== false);
  const [itens, setItens] = useState<ItemPedido[]>(() => {
    const inicial = servicoInicial ?? servicos.find((s) => s.ativo !== false)?.id;
    return inicial ? [{ servico_id: inicial, variacao_id: null, adicionais: [] }] : [];
  });
  const servico = itens[0]?.servico_id ?? "";
  const escolhido = resumoPedido(itens, ofertados, barbeiroServicos, barbeiro === "qualquer" ? null : barbeiro);
  const [dia, setDia] = useState(diaInicial);
  const [hora, setHora] = useState(horaInicial);
  const [encaixe, setEncaixe] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [buscando, setBuscando] = useState(false);
  const [novoCliente, setNovoCliente] = useState(false);
  const { data: livres = [], isFetching } = useHorariosLivres(
    barbearia.id,
    servico,
    barbeiro === "qualquer" ? null : barbeiro,
    dia,
    !encaixe,
    { itens },
  );

  const salvar = async () => {
    if (!hora) return void toast.error("Escolha o horário");
    if (zap.trim() && !telefoneValido(zap)) return void toast.error(ERRO_TELEFONE);
    if (encaixe && barbeiro === "qualquer") return void toast.error("Escolha o profissional para o encaixe");
    setSalvando(true);
    try {
      const criado = await criarAgendamento({
        cliente: cliente.trim().length >= 2 ? cliente.trim() : "Cliente de chegada",
        cliente_whatsapp: zap,
        barbeiro_id: barbeiro === "qualquer" ? null : barbeiro,
        servico_id: servico,
        itens,
        data_hora: `${dia}T${hora}`,
        encaixe,
        status: "confirmado",
      });
      onFechar();
      await onSalvo(criado.id, dia, criado.barbeiro_id);
      toast.success("Agendamento criado");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível agendar");
    } finally {
      setSalvando(false);
    }
  };

  const rodape = (
    <>
      <Button variant="outline" className="h-12" onClick={onFechar}>Descartar</Button>
      <Button className="h-12" disabled={salvando || !servico || !hora} onClick={salvar}>Salvar</Button>
    </>
  );
  if (buscando)
    return (
      <PainelLateral titulo="Novo agendamento" onFechar={onFechar} rodape={rodape}>
        <BuscaCliente
          onVoltar={() => setBuscando(false)}
          onEscolher={(c) => { setCliente(c.nome); setZap(c.whatsapp); setNovoCliente(false); setBuscando(false); }}
          onNovo={(t) => { setCliente(/\d{4}/.test(t) ? "" : t.trim()); setZap(/\d{4}/.test(t) ? t : ""); setNovoCliente(true); setBuscando(false); }}
        />
      </PainelLateral>
    );

  return (
    <PainelLateral titulo="Novo agendamento" onFechar={onFechar} rodape={rodape}>
        <div className="space-y-4">
          {novoCliente ? (
            <div className="space-y-3 rounded-xl border border-border p-4">
              <p className="text-sm font-semibold">Novo cliente</p>
              <Campo label="Nome">
                <Input value={cliente} onChange={(e) => setCliente(e.target.value)} placeholder="Nome do cliente" />
              </Campo>
              <Campo label="WhatsApp">
                <Input value={zap} onChange={(e) => setZap(e.target.value)} placeholder="(00) 00000-0000" />
              </Campo>
              <button type="button" className="text-xs text-muted-foreground underline" onClick={() => setBuscando(true)}>Buscar cliente cadastrado</button>
            </div>
          ) : (
            <CartaoCliente nome={cliente} zap={zap} onAbrir={() => setBuscando(true)} onLimpar={() => { setCliente(""); setZap(""); }} />
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo label={cap(tt.profissional)}>
              <select
                value={barbeiro}
                onChange={(e) => {
                  setBarbeiro(e.target.value);
                  if (!encaixe) setHora("");
                }}
                className="h-11 w-full rounded-lg border border-input bg-card px-3.5 text-sm"
              >
                <option value="qualquer">Qualquer disponível</option>
                {barbeiros.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.nome}
                  </option>
                ))}
              </select>
            </Campo>
          </div>
          <div>
            <p className="mb-2 text-sm font-medium">Serviços{itens.length > 0 && ` · ${escolhido.duracao} min · ${brl(escolhido.preco)}`}</p>
            <div className="max-h-72 overflow-y-auto rounded-xl border border-border p-2">
              <SelecaoServicos
                servicos={ofertados}
                itens={itens}
                onChange={(novos) => {
                  setItens(novos);
                  if (!encaixe) setHora("");
                }}
              />
            </div>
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
    </PainelLateral>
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
  const { data: livres = [], isFetching } = useHorariosLivres(barbearia.id, ag.servico_id, ag.barbeiro_id, dia, !encaixe, { agendamento: ag.id });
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
