import { useEffect, useMemo, useRef, useState } from "react";
import { formatarTelefone } from "@/lib/telefone";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Bell, BellRing, Check } from "lucide-react";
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

function apitar() {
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
  const { barbearia, agendamentos, servicos, marcarLidos } = useTenant();
  const [aberto, setAberto] = useState(false);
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
      (await supabase.from("conversas").select("id, telefone, motivo_handoff, canal").eq("barbearia_id", barbearia.id)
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
      apitar();
      toast.warning("Cliente pediu atendimento", { description: `${formatarTelefone(p.telefone)} · ${p.motivo_handoff || "Atendente IA"}` });
    }
  }, [pedidos]);
  const { data: pedidosLoja = [] } = useQuery({
    queryKey: ["loja-nao-lidos", barbearia.id],
    refetchInterval: 15_000,
    queryFn: async () =>
      (await supabase.from("pedidos").select("id, numero, cliente, total").eq("barbearia_id", barbearia.id)
        .eq("origem", "loja").eq("lido", false).order("created_at", { ascending: false }).limit(20)).data ?? [],
  });
  const lojaVistos = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (lojaVistos.current === null) { lojaVistos.current = new Set(pedidosLoja.map((p) => p.id)); return; }
    for (const p of pedidosLoja) {
      if (lojaVistos.current.has(p.id)) continue;
      lojaVistos.current.add(p.id);
      apitar();
      toast.success(`Novo pedido #${p.numero} na loja`, { description: `${p.cliente} · ${Number(p.total).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}` });
    }
  }, [pedidosLoja]);
  const totalAvisos = naoLidos.length + pedidos.length + pedidosLoja.length + (cotaEsgotada ? 1 : 0);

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
          apitar();
          toast.success("Novo agendamento!", {
            description: `${novo.cliente} · ${dataBR(novo.data_hora)} às ${novo.data_hora.slice(11, 16)}`,
          });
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
    toast.success("Avisos ativados neste aparelho.");
    location.reload();
  };

  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Notificações"
          className="relative flex h-11 w-11 items-center justify-center rounded-xl hover:bg-muted"
        >
          {totalAvisos > 0 ? (
            <BellRing className="h-5 w-5 text-brand" />
          ) : (
            <Bell className="h-5 w-5" />
          )}
          {totalAvisos > 0 && (
            <span className="absolute right-1 top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1 text-[11px] font-semibold text-brand-foreground">
              {totalAvisos}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
          <p className="font-display font-semibold">Novos agendamentos</p>
          {naoLidos.length > 0 && (
            <Button
              size="sm"
              variant="ghost"
              className="rounded-full"
              onClick={() => marcarLidos(naoLidos.map((a) => a.id))}
            >
              <Check className="mr-1 h-3.5 w-3.5" /> Marcar lidos
            </Button>
          )}
        </div>
        {cotaEsgotada && (
          <Link to="/painel/atendente" onClick={() => setAberto(false)} className="flex items-start gap-3 border-b border-border px-4 py-3">
            <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-destructive" />
            <span className="min-w-0">
              <span className="block text-sm font-medium">Cota do Atendente IA esgotada</span>
              <span className="block text-xs text-muted-foreground">A IA parou de atender novas conversas este mês.</span>
            </span>
          </Link>
        )}
        {pedidosLoja.map((p) => (
          <Link key={p.id} to="/painel/produtos" onClick={() => setAberto(false)} className="flex items-start gap-3 border-b border-border px-4 py-3">
            <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand" />
            <span className="min-w-0">
              <span className="block text-sm font-medium">Novo pedido #{p.numero} na loja</span>
              <span className="block text-xs text-muted-foreground">{p.cliente} · {Number(p.total).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</span>
            </span>
          </Link>
        ))}
        {pedidos.length > 0 && (
          <ul className="divide-y divide-border border-b border-border">
            {pedidos.map((c) => (
              <li key={c.id} className="flex items-start gap-3 px-4 py-3">
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-destructive" />
                <Link to={c.canal === "whatsapp" ? "/painel/conversas" : "/painel/atendente"} className="min-w-0 flex-1" onClick={() => setAberto(false)}>
                  <p className="truncate text-sm font-medium">Cliente pediu atendimento humano</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {formatarTelefone(c.telefone)} · {c.motivo_handoff || "Atendente IA"}{c.canal === "simulador" ? " (teste)" : ""}
                  </p>
                </Link>
                <button type="button" className="text-xs text-muted-foreground hover:text-foreground"
                  onClick={async () => { await supabase.rpc("ia_painel_conversa", { _id: c.id, _acao: "visto" }); recarregarPedidos(); }}>
                  ok
                </button>
              </li>
            ))}
          </ul>
        )}
        <ul className="max-h-72 divide-y divide-border overflow-y-auto">
          {naoLidos.length === 0 && (
            <li className="px-4 py-6 text-center text-sm text-muted-foreground">
              Nada de novo por aqui.
            </li>
          )}
          {naoLidos.map((a) => (
            <li key={a.id} className="flex items-start gap-3 px-4 py-3">
              <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{a.cliente}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {dataBR(a.data_hora)} às {a.data_hora.slice(11, 16)} ·{" "}
                  {servicos.find((s) => s.id === a.servico_id)?.nome ?? "Serviço"} · {brl(a.total)}
                </p>
              </div>
              <button
                type="button"
                className="text-xs text-muted-foreground hover:text-foreground"
                onClick={() => marcarLidos([a.id])}
              >
                ok
              </button>
            </li>
          ))}
        </ul>
        <div className="border-t border-border p-3">
          <Button variant="outline" className="min-h-11 w-full rounded-full" onClick={ativarPush}>
            Receber avisos no celular
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
