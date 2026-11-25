import { useEffect, useMemo, useRef, useState } from "react";
import { useAniversariantes } from "./aniversariantes";
import { formatarTelefone } from "@/lib/telefone";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { AlertTriangle, Bell, BellRing, Cake, CalendarDays, CalendarX, Check, MessageCircle, Settings2, ShoppingBag, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { supabase } from "@/integrations/supabase/client";
import { chavePublicaPush } from "@/lib/push.functions";
import { useTenant } from "@/lib/tenant";
import { brl, dataBR } from "@/lib/tipos";
import { registrarServiceWorker } from "@/lib/pwa";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { useIsMobile } from "@/hooks/use-mobile";
import { camposEtapa } from "@/lib/loja";
import { grupoDia, PREFS_PADRAO, rotuloContador, tempoRelativo, type PrefsAvisos, type TipoAviso } from "@/lib/avisos";

const CHAVE_PREFS = "operah:prefs-avisos";
let somLigado = true;

function apitar() {
  if (!somLigado) return;
  try {
    const ctx = new (window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.45);
    osc.start();
    osc.stop(ctx.currentTime + 0.5);
  } catch {
    // som é um extra; silêncio não quebra nada
  }
}

function paraUint8(base64: string) {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const bin = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...bin].map((c) => c.charCodeAt(0)));
}

export function Notificacoes() {
  const { barbearia, agendamentos, servicos, marcarLidos, atualizarStatus } = useTenant();
  const [aberto, setAberto] = useState(false);
  const [aba, setAba] = useState<"todos" | TipoAviso>("todos");
  const [mostrarPrefs, setMostrarPrefs] = useState(false);
  const [prefs, setPrefs] = useState<PrefsAvisos>(PREFS_PADRAO);
  const [pushAtivo, setPushAtivo] = useState(false);
  const [pulsar, setPulsar] = useState(false);
  const [cancelamentos, setCancelamentos] = useState<{ id: string; cliente: string; data_hora: string; em: string }[]>([]);
  const mobile = useIsMobile();
  const navigate = useNavigate();
  const prefsRef = useRef(prefs);
  useEffect(() => {
    try { const v = localStorage.getItem(CHAVE_PREFS); if (v) setPrefs({ ...PREFS_PADRAO, ...JSON.parse(v) }); } catch { /* ignora */ }
    if ("Notification" in window && Notification.permission === "granted") setPushAtivo(true);
  }, []);
  useEffect(() => {
    prefsRef.current = prefs; somLigado = prefs.som;
    try { localStorage.setItem(CHAVE_PREFS, JSON.stringify(prefs)); } catch { /* ignora */ }
  }, [prefs]);
  const jaVistos = useRef<Set<string>>(new Set());
  const iniciado = useRef(false);

  const naoLidos = useMemo(
    () =>
      agendamentos
        .filter((a) => !a.lido && a.status !== "cancelado")
        .sort((a, b) => (a.created_at ?? "") < (b.created_at ?? "") ? 1 : -1),
    [agendamentos],
  );

  const { data: pedidos = [], refetch: recarregarPedidos } = useQuery({
    queryKey: ["ia-handoffs", barbearia.id],
    refetchInterval: 10_000,
    queryFn: async () =>
      (await supabase.from("conversas").select("id, telefone, motivo_handoff, canal, ultima_msg_em").eq("barbearia_id", barbearia.id)
        .eq("status", "humano").eq("handoff_visto", false).order("ultima_msg_em", { ascending: false })).data ?? [],
  });
  const { data: cotaEsgotada = false } = useQuery({
    queryKey: ["ia-cota", barbearia.id],
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data } = await supabase.from("ia_uso_mensal").select("mes, cota_avisada").eq("barbearia_id", barbearia.id).order("mes", { ascending: false }).limit(1).maybeSingle();
      const mesAtual = new Date().toISOString().slice(0, 7);
      return !!data?.cota_avisada && String(data.mes).slice(0, 7) === mesAtual;
    },
  });
  // Toca e mostra aviso quando chega um novo pedido de atendimento humano.
  const pedidosVistos = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (pedidosVistos.current === null) { pedidosVistos.current = new Set(pedidos.map((p) => p.id)); return; }
    for (const p of pedidos) {
      if (pedidosVistos.current.has(p.id)) continue;
      pedidosVistos.current.add(p.id);
      if (!prefsRef.current.tipos.atendimento) continue;
      apitar(); setPulsar(true);
      toast.warning("Cliente pediu atendimento", { description: `${formatarTelefone(p.telefone)} · ${p.motivo_handoff || "Atendente IA"}` });
    }
  }, [pedidos]);
  const { data: pedidosLoja = [], refetch: recarregarLoja } = useQuery({
    queryKey: ["loja-nao-lidos", barbearia.id],
    refetchInterval: 15_000,
    queryFn: async () =>
      (await supabase.from("pedidos").select("id, numero, cliente, total, created_at").eq("barbearia_id", barbearia.id)
        .eq("origem", "loja").eq("lido", false).order("created_at", { ascending: false }).limit(20)).data ?? [],
  });
  const lojaVistos = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (lojaVistos.current === null) { lojaVistos.current = new Set(pedidosLoja.map((p) => p.id)); return; }
    for (const p of pedidosLoja) {
      if (lojaVistos.current.has(p.id)) continue;
      lojaVistos.current.add(p.id);
      if (!prefsRef.current.tipos.loja) continue;
      apitar(); setPulsar(true);
      toast.success(`Novo pedido #${p.numero} na loja`, { description: `${p.cliente} · ${Number(p.total).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}` });
    }
  }, [pedidosLoja]);

  // Aviso instantâneo quando um cliente agenda.
  useEffect(() => {
    const canal = supabase
      .channel(`avisos-${barbearia.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "agendamentos",
          filter: `barbearia_id=eq.${barbearia.id}`,
        },
        (payload) => {
          const novo = payload.new as { id: string; cliente: string; data_hora: string };
          if (jaVistos.current.has(novo.id)) return;
          jaVistos.current.add(novo.id);
          if (!prefsRef.current.tipos.agenda) return;
          apitar(); setPulsar(true);
          toast.success("Novo agendamento!", {
            description: `${novo.cliente} · ${dataBR(novo.data_hora)} às ${novo.data_hora.slice(11, 16)}`,
          });
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "agendamentos", filter: `barbearia_id=eq.${barbearia.id}` },
        (payload) => {
          const novo = payload.new as { id: string; cliente: string; data_hora: string; status: string };
          const antigo = payload.old as { status?: string };
          if (novo.status !== "cancelado" || antigo.status === "cancelado") return;
          setCancelamentos((l) => l.some((c) => c.id === novo.id) ? l : [{ id: novo.id, cliente: novo.cliente, data_hora: novo.data_hora, em: new Date().toISOString() }, ...l].slice(0, 20));
          if (!prefsRef.current.tipos.agenda) return;
          apitar(); setPulsar(true);
          toast.warning("Agendamento cancelado", { description: `${novo.cliente} · ${dataBR(novo.data_hora)} às ${novo.data_hora.slice(11, 16)}` });
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(canal);
    };
  }, [barbearia.id]);

  // Inscreve o aparelho para receber aviso mesmo com o app fechado.
  useEffect(() => {
    if (iniciado.current) return;
    iniciado.current = true;
    (async () => {
      try {
        if (!("serviceWorker" in navigator) || !("PushManager" in window)) return;
        if (Notification.permission !== "granted") return;
        const reg = await registrarServiceWorker();
        if (!reg) return;
        const { chave } = await chavePublicaPush();
        if (!chave) return;
        const inscricao =
          (await reg.pushManager.getSubscription()) ??
          (await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: paraUint8(chave),
          }));
        const json = inscricao.toJSON();
        await supabase.from("push_inscricoes").upsert(
          {
            barbearia_id: barbearia.id,
            endpoint: inscricao.endpoint,
            p256dh: json.keys?.["p256dh"] ?? "",
            auth: json.keys?.["auth"] ?? "",
          } as never,
          { onConflict: "endpoint" },
        );
      } catch {
        // sem push é só o aviso dentro do app
      }
    })();
  }, [barbearia.id]);

  const ativarPush = async () => {
    if (!("Notification" in window)) {
      toast.error("Este aparelho não suporta avisos.");
      return;
    }
    if (window.top !== window.self) {
      toast("Abra o app em uma aba própria para ativar os avisos.");
      return;
    }
    const permissao = await Notification.requestPermission();
    if (permissao !== "granted") {
      toast.error("Avisos bloqueados nas configurações do navegador.");
      return;
    }
    iniciado.current = false;
    setPushAtivo(true);
    toast.success("Avisos ativados neste aparelho.");
    location.reload();
  };

  const { data: aniversariosHoje } = useAniversariantes("hoje");
  const { data: aniversariosSemana } = useAniversariantes("semana");
  const [anivProxDispensado, setAnivProxDispensado] = useState(false);
  useEffect(() => { setAnivProxDispensado(localStorage.getItem("operah:aniv-prox-dispensado") === new Date().toISOString().slice(0, 10)); }, []);
  const [anivDispensado, setAnivDispensado] = useState(false);
  useEffect(() => { setAnivDispensado(localStorage.getItem("operah:aniv-dispensado") === new Date().toISOString().slice(0, 10)); }, []);
  useEffect(() => { if (!pulsar) return; const t = setTimeout(() => setPulsar(false), 2500); return () => clearTimeout(t); }, [pulsar]);

  type Item = {
    id: string; tipo: TipoAviso; urgente?: boolean; titulo: string; detalhe: string; em: string | null;
    icone: typeof Bell; abrir: () => void; dispensar?: () => Promise<unknown> | void;
    acao?: { rotulo: string; fazer: () => Promise<unknown> | void } | undefined;
  };
  const fechar = () => setAberto(false);
  const ir = (to: string) => () => { fechar(); navigate({ href: to }); };
  const nomeServico = (id: string | null) => servicos.find((s) => s.id === id)?.nome ?? "Serviço";
  const executar = (f: () => Promise<unknown> | void, ok?: string) => async () => {
    try { await f(); if (ok) toast.success(ok); } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível concluir."); }
  };

  const itens: Item[] = [];
  const hojeAniv = new Date().toISOString().slice(0, 10);
  if ((aniversariosHoje?.lista.length ?? 0) > 0 && !anivDispensado) {
    const nomes = aniversariosHoje!.lista.map((a) => a.nome.split(" ")[0]);
    itens.push({ id: `aniv-${hojeAniv}`, tipo: "agenda", titulo: `Hoje é aniversário de ${nomes.length > 3 ? `${nomes.slice(0, 3).join(", ")} e mais ${nomes.length - 3}` : nomes.join(" e ")}`,
      detalhe: "Toque para parabenizar pelo WhatsApp.", em: null, icone: Cake, abrir: ir("/painel/clientes?aba=aniversariantes"),
      dispensar: () => { localStorage.setItem("operah:aniv-dispensado", hojeAniv); setAnivDispensado(true); } });
  }
  const proximos = (aniversariosSemana?.lista ?? []).filter((a) => a.dias >= 1 && a.dias <= 3);
  if (proximos.length > 0 && !anivProxDispensado) {
    itens.push({ id: `aniv-prox-${hojeAniv}`, tipo: "agenda", titulo: `${proximos.length} ${proximos.length === 1 ? "aniversário" : "aniversários"} nos próximos 3 dias`,
      detalhe: proximos.slice(0, 3).map((a) => `${a.nome.split(" ")[0]} (${a.dias === 1 ? "amanhã" : `em ${a.dias} dias`})`).join(", "), em: null, icone: Cake,
      abrir: ir("/painel/clientes?aba=aniversariantes"),
      dispensar: () => { localStorage.setItem("operah:aniv-prox-dispensado", hojeAniv); setAnivProxDispensado(true); } });
  }
  if (cotaEsgotada) itens.push({ id: "cota", tipo: "atendimento", urgente: true, titulo: "Cota do Atendente IA esgotada", detalhe: "A IA parou de atender novas conversas este mês.", em: null, icone: AlertTriangle, abrir: ir("/painel/atendente") });
  for (const c of pedidos) itens.push({
    id: `h-${c.id}`, tipo: "atendimento", urgente: true, titulo: "Cliente pediu atendimento humano",
    detalhe: `${formatarTelefone(c.telefone)} · ${c.motivo_handoff || "Atendente IA"}${c.canal === "simulador" ? " (teste)" : ""}`,
    em: c.ultima_msg_em, icone: MessageCircle, abrir: ir(c.canal === "whatsapp" ? "/painel/conversas" : "/painel/atendente"),
    acao: { rotulo: "Responder", fazer: ir(c.canal === "whatsapp" ? "/painel/conversas" : "/painel/atendente") },
    dispensar: async () => { await supabase.rpc("ia_painel_conversa", { _id: c.id, _acao: "visto" }); await recarregarPedidos(); },
  });
  for (const p of pedidosLoja) itens.push({
    id: `l-${p.id}`, tipo: "loja", titulo: `Novo pedido #${p.numero} na loja`,
    detalhe: `${p.cliente} · ${brl(Number(p.total))}`, em: p.created_at, icone: ShoppingBag, abrir: ir("/painel/produtos"),
    acao: { rotulo: "Separar", fazer: executar(async () => {
      const { error } = await supabase.from("pedidos").update({ ...camposEtapa("separado"), lido: true } as never).eq("id", p.id);
      if (error) throw error; await recarregarLoja();
    }, "Pedido marcado como separado.") },
    dispensar: async () => { await supabase.from("pedidos").update({ lido: true } as never).eq("id", p.id); await recarregarLoja(); },
  });
  for (const c of cancelamentos) itens.push({
    id: `c-${c.id}`, tipo: "agenda", urgente: false, titulo: `${c.cliente} cancelou`, detalhe: `${dataBR(c.data_hora)} às ${c.data_hora.slice(11, 16)}`,
    em: c.em, icone: CalendarX, abrir: ir("/painel/agenda"), dispensar: () => setCancelamentos((l) => l.filter((x) => x.id !== c.id)),
  });
  for (const a of naoLidos) itens.push({
    id: `a-${a.id}`, tipo: "agenda", titulo: `Novo agendamento · ${a.cliente}`,
    detalhe: `${dataBR(a.data_hora)} às ${a.data_hora.slice(11, 16)} · ${nomeServico(a.servico_id)} · ${brl(a.total)}`,
    em: a.created_at ?? null, icone: CalendarDays, abrir: ir("/painel/agenda"),
    acao: a.status === "pendente" ? { rotulo: "Confirmar", fazer: executar(async () => { await atualizarStatus(a.id, "confirmado"); await marcarLidos([a.id]); }, "Agendamento confirmado.") } : undefined,
    dispensar: () => marcarLidos([a.id]),
  });

  const visiveis = itens.filter((i) => prefs.tipos[i.tipo]);
  const totalAvisos = visiveis.length;
  const contar = (t: TipoAviso) => visiveis.filter((i) => i.tipo === t).length;
  const filtrados = visiveis.filter((i) => aba === "todos" || i.tipo === aba)
    .sort((a, b) => Number(!!b.urgente) - Number(!!a.urgente) || ((a.em ?? "") < (b.em ?? "") ? 1 : -1));
  const urgentes = filtrados.filter((i) => i.urgente);
  const grupos = (["Hoje", "Ontem", "Anteriores"] as const).map((g) => ({ g, lista: filtrados.filter((i) => !i.urgente && grupoDia(i.em) === g) })).filter((x) => x.lista.length);

  const marcarTudo = executar(async () => {
    await Promise.all(filtrados.filter((i) => i.dispensar && i.id !== "cota").map((i) => i.dispensar!()));
  }, "Tudo marcado como lido.");

  const cores: Record<TipoAviso, string> = { agenda: "bg-brand-soft text-foreground", loja: "bg-secondary text-secondary-foreground", atendimento: "bg-destructive/10 text-destructive" };

  const Linha = ({ i }: { i: Item }) => {
    const [dx, setDx] = useState(0);
    const ini = useRef<number | null>(null);
    return (
      <li
        className="relative touch-pan-y px-3 py-1"
        style={{ transform: `translateX(${dx}px)`, opacity: 1 - Math.min(Math.abs(dx) / 200, 0.6), transition: ini.current === null ? "transform .2s, opacity .2s" : undefined }}
        onTouchStart={(e) => { ini.current = e.touches[0]?.clientX ?? null; }}
        onTouchMove={(e) => { if (ini.current !== null && i.dispensar) setDx((e.touches[0]?.clientX ?? 0) - ini.current); }}
        onTouchEnd={() => { const d = dx; ini.current = null; if (Math.abs(d) > 90 && i.dispensar) { void i.dispensar(); } setDx(0); }}
      >
        <div className={`flex items-start gap-3 rounded-2xl p-2.5 ${i.urgente ? "bg-destructive/5" : "hover:bg-muted/60"}`}>
          <span className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl ${i.urgente ? cores.atendimento : cores[i.tipo]}`}><i.icone className="h-4 w-4" /></span>
          <button type="button" onClick={i.abrir} className="min-w-0 flex-1 text-left">
            <span className={`block truncate text-sm font-medium ${i.urgente ? "text-destructive" : ""}`}>{i.titulo}</span>
            <span className="block truncate text-xs text-muted-foreground">{i.detalhe}</span>
            {i.em && <span className="mt-0.5 block text-[11px] text-muted-foreground">{tempoRelativo(i.em)}</span>}
            {i.acao && (
              <span className="mt-2 flex gap-2">
                <span role="button" tabIndex={0} onClick={(e) => { e.stopPropagation(); void i.acao!.fazer(); }}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.stopPropagation(); void i.acao!.fazer(); } }}
                  className="inline-flex min-h-8 items-center rounded-full bg-foreground px-3 text-xs font-medium text-background">{i.acao.rotulo}</span>
                <span className="inline-flex min-h-8 items-center rounded-full border border-border px-3 text-xs">Ver</span>
              </span>
            )}
          </button>
          {i.dispensar && (
            <button type="button" aria-label="Dispensar aviso" onClick={executar(i.dispensar)} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </li>
    );
  };

  const abas: { id: "todos" | TipoAviso; nome: string; n: number }[] = [
    { id: "todos", nome: "Todos", n: totalAvisos }, { id: "agenda", nome: "Agenda", n: contar("agenda") },
    { id: "loja", nome: "Loja", n: contar("loja") }, { id: "atendimento", nome: "Atendimento", n: contar("atendimento") },
  ];

  const conteudo = (
    <div className="flex max-h-[inherit] flex-col">
      <div className="flex shrink-0 items-center justify-between gap-2 px-4 pt-3">
        <p className="font-display text-base font-semibold">Avisos</p>
        <div className="flex items-center gap-1">
          {filtrados.some((i) => i.dispensar) && (
            <Button size="sm" variant="ghost" className="rounded-full text-xs" onClick={marcarTudo}><Check className="mr-1 h-3.5 w-3.5" /> Marcar tudo como lido</Button>
          )}
          <Button size="icon" variant="ghost" aria-label="Preferências de avisos" className="h-8 w-8 rounded-full" onClick={() => setMostrarPrefs((v) => !v)}><Settings2 className="h-4 w-4" /></Button>
        </div>
      </div>
      {mostrarPrefs ? (
        <div className="space-y-3 px-4 py-4 text-sm">
          <label className="flex items-center justify-between gap-3"><span>Tocar som</span><Switch checked={prefs.som} onCheckedChange={(v) => setPrefs((p) => ({ ...p, som: v }))} /></label>
          {(["agenda", "loja", "atendimento"] as TipoAviso[]).map((t) => (
            <label key={t} className="flex items-center justify-between gap-3">
              <span>{{ agenda: "Agendamentos e cancelamentos", loja: "Pedidos da loja", atendimento: "Atendimento e IA" }[t]}</span>
              <Switch checked={prefs.tipos[t]} onCheckedChange={(v) => setPrefs((p) => ({ ...p, tipos: { ...p.tipos, [t]: v } }))} />
            </label>
          ))}
          <p className="text-xs text-muted-foreground">Vale só para este aparelho.</p>
          <Button variant="outline" className="w-full rounded-full" onClick={() => setMostrarPrefs(false)}>Voltar aos avisos</Button>
        </div>
      ) : (
        <>
          <div className="flex shrink-0 gap-1 overflow-x-auto px-3 py-2 [scrollbar-width:none]">
            {abas.map((a) => (
              <button key={a.id} type="button" onClick={() => setAba(a.id)}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${aba === a.id ? "bg-foreground text-background" : "bg-muted text-muted-foreground hover:text-foreground"}`}>
                {a.nome}{a.n > 0 && <span className="ml-1 opacity-70">{rotuloContador(a.n)}</span>}
              </button>
            ))}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto pb-2">
            {filtrados.length === 0 && (
              <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
                <span className="grid h-12 w-12 place-items-center rounded-2xl bg-muted"><Bell className="h-5 w-5 text-muted-foreground" /></span>
                <p className="text-sm font-medium">Tudo em dia</p>
                <p className="text-xs text-muted-foreground">Novos agendamentos, pedidos e pedidos de atendimento aparecem aqui.</p>
              </div>
            )}
            {urgentes.length > 0 && (<><p className="px-4 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-destructive">Precisa de atenção</p><ul>{urgentes.map((i) => <Linha key={i.id} i={i} />)}</ul></>)}
            {grupos.map(({ g, lista }) => (
              <div key={g}>
                <p className="px-4 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{g}</p>
                <ul>{lista.map((i) => <Linha key={i.id} i={i} />)}</ul>
              </div>
            ))}
          </div>
        </>
      )}
      <div className="border-t border-border p-3">
        {pushAtivo ? (
          <p className="flex items-center justify-center gap-2 text-xs text-muted-foreground"><Check className="h-3.5 w-3.5 text-brand" /> Avisos no celular ativados neste aparelho</p>
        ) : (
          <Button variant="outline" className="min-h-11 w-full rounded-full" onClick={ativarPush}>Receber avisos no celular</Button>
        )}
      </div>
    </div>
  );

  const gatilho = (
    <button type="button" aria-label={`Avisos${totalAvisos ? ` (${totalAvisos})` : ""}`} onClick={mobile ? () => setAberto(true) : undefined}
      className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl hover:bg-muted">
      {totalAvisos > 0 ? <BellRing className={`h-5 w-5 text-brand ${pulsar ? "animate-bounce" : ""}`} /> : <Bell className="h-5 w-5" />}
      {totalAvisos > 0 && (
        <span className={`absolute right-0.5 top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-semibold ${urgentes.length || itens.some((i) => i.urgente) ? "bg-destructive text-destructive-foreground" : "bg-brand text-brand-foreground"}`}>
          {pulsar && <span className="absolute inset-0 animate-ping rounded-full bg-brand/60" />}
          <span className="relative">{rotuloContador(totalAvisos)}</span>
        </span>
      )}
    </button>
  );

  if (mobile) {
    return (
      <>
        {gatilho}
        <Sheet open={aberto} onOpenChange={setAberto}>
          <SheetContent side="bottom" className="flex h-[88vh] flex-col rounded-t-3xl p-0 pb-[env(safe-area-inset-bottom)]">
            <SheetHeader className="sr-only"><SheetTitle>Avisos</SheetTitle></SheetHeader>
            <div className="mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-full bg-muted" />
            <div className="min-h-0 flex-1">{conteudo}</div>
          </SheetContent>
        </Sheet>
      </>
    );
  }

  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverTrigger asChild>{gatilho}</PopoverTrigger>
      <PopoverContent align="end" className="flex max-h-[min(36rem,80vh)] w-96 flex-col p-0">{conteudo}</PopoverContent>
    </Popover>
  );
}
