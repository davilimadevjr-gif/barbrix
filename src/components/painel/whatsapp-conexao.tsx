import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useTenant } from "@/lib/tenant";
import { formatarTelefone } from "@/lib/telefone";
import { conectarWA, desconectarWA, estadoWA } from "@/lib/whatsapp.functions";
import type { EstadoWA } from "@/lib/whatsapp.server";

const CUSTO_POR_MIL_TOKENS = 0.01; // estimativa em R$, só para referência

/** Situação da sessão. Consulta a cada 2 s enquanto pareia (o QR Code troca sozinho). */
export function useEstadoWA() {
  const { barbearia } = useTenant();
  const fn = useServerFn(estadoWA);
  return useQuery({
    queryKey: ["wa-estado", barbearia.id],
    queryFn: () => fn(),
    refetchInterval: (q) => (["conectando", "qr"].includes(q.state.data?.status ?? "") ? 2_000 : 30_000),
  });
}

export function ConexaoWhatsApp() {
  const { barbearia } = useTenant();
  const qc = useQueryClient();
  const conectarFn = useServerFn(conectarWA);
  const desconectarFn = useServerFn(desconectarWA);
  const { data: estado } = useEstadoWA();
  const { data: cfg } = useQuery({
    queryKey: ["wa-config", barbearia.id, estado?.status === "conectado"],
    queryFn: async () => (await supabase.from("whatsapp_config").select("ativo, ultimo_erro, lembrete_horas, retencao_dias").eq("barbearia_id", barbearia.id).maybeSingle()).data,
  });
  const [pref, setPref] = useState({ horas: "24, 2", retencao: 90, ativo: true });
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    if (cfg) setPref({ horas: (cfg.lembrete_horas ?? []).join(", "), retencao: cfg.retencao_dias, ativo: cfg.ativo });
  }, [cfg]);

  const rodar = async (fn: () => Promise<EstadoWA>) => {
    setOcupado(true);
    try {
      const r = await fn();
      qc.setQueryData(["wa-estado", barbearia.id], r);
      if (r.erro) toast.error(r.erro);
    } catch { toast.error("Não foi possível agora. Tente de novo."); }
    finally { setOcupado(false); }
  };
  const salvarPref = async () => {
    const horas = pref.horas.split(",").map((s) => parseInt(s.trim(), 10)).filter((n) => n > 0);
    const { data } = await supabase.rpc("wa_salvar_preferencias", { _barbearia_id: barbearia.id, _horas: horas, _retencao: pref.retencao, _ativo: pref.ativo });
    const r = data as { ok: boolean; erro?: string } | null;
    if (r?.ok) { toast.success("Preferências salvas."); qc.invalidateQueries({ queryKey: ["wa-config", barbearia.id] }); } else toast.error(r?.erro ?? "Não foi possível salvar.");
  };
  const status = estado?.status ?? "desconectado";
  const erro = estado?.erro ?? (status === "desconectado" ? cfg?.ultimo_erro : null);

  return (
    <section className="space-y-4 rounded-2xl border border-border/60 bg-card p-5">
      <div>
        <p className="font-display font-semibold">Conectar WhatsApp</p>
        <p role="status" className="text-xs text-muted-foreground">
          {!estado ? "Verificando…" : status === "conectado" ? `Conectado: ${formatarTelefone(estado.numero)}` : status === "qr" ? "Aguardando a leitura do QR Code." : status === "conectando" ? "Conectando…" : "Ainda não conectado."}
        </p>
        {erro && <p className="mt-1 text-xs text-destructive">{erro}</p>}
      </div>
      {status === "qr" && estado?.qr && (
        <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
          <div className="rounded-xl bg-white p-3"><QRCodeSVG value={estado.qr} size={220} title="QR Code para conectar o WhatsApp" /></div>
          <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
            <li>Abra o WhatsApp no celular do seu negócio.</li>
            <li>Toque em <b>Aparelhos conectados</b> e em <b>Conectar um aparelho</b>.</li>
            <li>Aponte a câmera para este código.</li>
          </ol>
        </div>
      )}
      {status === "desconectado" && (
        <p className="rounded-xl bg-muted p-3 text-xs text-muted-foreground">
          Use o número do negócio, não o pessoal: com o atendente ligado, a IA responde a quem escrever para ele. A conexão por QR Code não é oficial do WhatsApp, e o número pode ser bloqueado se mandar muitas mensagens para quem não espera.
        </p>
      )}
      {estado && (status === "desconectado"
        ? <Button onClick={() => rodar(() => conectarFn())} disabled={ocupado}>Gerar QR Code</Button>
        : status === "conectado"
          ? <Button variant="outline" disabled={ocupado} onClick={() => { if (confirm("Desconectar o WhatsApp? Lembretes e respostas automáticas param.")) void rodar(() => desconectarFn()); }}>Desconectar</Button>
          : <Button variant="ghost" onClick={() => rodar(() => desconectarFn())} disabled={ocupado}>Cancelar</Button>)}
      {cfg && (
        <div className="space-y-3 border-t border-border/60 pt-4">
          <div className="flex items-center justify-between"><Label>Responder pelo WhatsApp</Label><Switch checked={pref.ativo} onCheckedChange={(v) => setPref({ ...pref, ativo: v })} /></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><Label>Lembretes (horas antes)</Label><Input value={pref.horas} onChange={(e) => setPref({ ...pref, horas: e.target.value })} />
              <p className="mt-1 text-xs text-muted-foreground">Até 2, ex.: 24, 2. No 1º o cliente pode responder CONFIRMAR ou CANCELAR; o 2º só avisa.</p></div>
            <div><Label>Apagar mensagens após (dias)</Label><Input type="number" min={7} max={3650} value={pref.retencao} onChange={(e) => setPref({ ...pref, retencao: Number(e.target.value) })} /></div>
          </div>
          <Button variant="outline" onClick={salvarPref}>Salvar preferências</Button>
        </div>
      )}
    </section>
  );
}

export function MetricasIA() {
  const { barbearia } = useTenant();
  const { data } = useQuery({
    queryKey: ["ia-metricas", barbearia.id],
    queryFn: async () => (await supabase.rpc("ia_metricas", { _barbearia_id: barbearia.id })).data as Record<string, number> | null,
  });
  const itens = [
    ["Conversas", data?.["conversas"] ?? 0],
    ["Agendamentos pela IA", data?.["agendamentos_ia"] ?? 0],
    ["Passadas à equipe", data?.["handoffs"] ?? 0],
    ["Mensagens", data?.["mensagens"] ?? 0],
  ] as const;
  const custo = ((data?.["tokens"] ?? 0) / 1000) * CUSTO_POR_MIL_TOKENS;
  return (
    <section className="rounded-2xl border border-border/60 bg-card p-5">
      <p className="mb-3 font-display font-semibold">Este mês no WhatsApp</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {itens.map(([k, v]) => <div key={k}><p className="text-2xl font-semibold">{v}</p><p className="text-xs text-muted-foreground">{k}</p></div>)}
        <div><p className="text-2xl font-semibold">{custo.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</p><p className="text-xs text-muted-foreground">Custo estimado da IA</p></div>
      </div>
    </section>
  );
}

export function DadosDoCliente() {
  const { barbearia } = useTenant();
  const [tel, setTel] = useState("");
  const exec = async (acao: "exportar" | "excluir") => {
    if (acao === "excluir" && !confirm("Apagar conversas e dados pessoais deste telefone? Não dá para desfazer.")) return;
    const { data } = await supabase.rpc("lgpd_telefone", { _barbearia_id: barbearia.id, _telefone: tel, _acao: acao });
    const r = data as { ok: boolean; erro?: string } | null;
    if (!r?.ok) { toast.error(r?.erro ?? "Não foi possível."); return; }
    if (acao === "exportar") {
      const url = URL.createObjectURL(new Blob([JSON.stringify(r, null, 2)], { type: "application/json" }));
      const a = document.createElement("a"); a.href = url; a.download = `dados-${tel.replace(/\D/g, "")}.json`; a.click(); URL.revokeObjectURL(url);
    } else toast.success("Dados removidos.");
  };
  return (
    <section className="space-y-3 rounded-2xl border border-border/60 bg-card p-5">
      <p className="font-display font-semibold">Dados de um cliente (LGPD)</p>
      <Input placeholder="Telefone com DDD" value={tel} onChange={(e) => setTel(e.target.value)} />
      <div className="flex gap-2">
        <Button variant="outline" onClick={() => exec("exportar")} disabled={tel.replace(/\D/g, "").length < 10}>Exportar</Button>
        <Button variant="destructive" onClick={() => exec("excluir")} disabled={tel.replace(/\D/g, "").length < 10}>Excluir</Button>
      </div>
    </section>
  );
}
