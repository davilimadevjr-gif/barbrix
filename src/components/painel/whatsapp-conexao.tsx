import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useTenant } from "@/lib/tenant";
import { ModelosWA } from "@/components/painel/modelos-wa";
import { desconectarWA, salvarConexaoWA, testarConexaoWA } from "@/lib/whatsapp.functions";

const URL_PUBLICA = "https://barbrix.lovable.app";
const CUSTO_POR_MIL_TOKENS = 0.01; // estimativa em R$, só para referência

export function ConexaoWhatsApp() {
  const { barbearia } = useTenant();
  const qc = useQueryClient();
  const salvarFn = useServerFn(salvarConexaoWA);
  const testarFn = useServerFn(testarConexaoWA);
  const desconectarFn = useServerFn(desconectarWA);
  const { data: cfg } = useQuery({
    queryKey: ["wa-config", barbearia.id],
    queryFn: async () => (await supabase.from("whatsapp_config").select("phone_number_id, waba_id, ativo, numero_exibicao, verificado_em, ultimo_erro, lembrete_horas, retencao_dias").eq("barbearia_id", barbearia.id).maybeSingle()).data,
  });
  const [f, setF] = useState({ pnid: "", waba: "", token: "" });
  const [pref, setPref] = useState({ horas: "24, 2", retencao: 90, ativo: true });
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    if (cfg) {
      setF((x) => ({ ...x, pnid: cfg.phone_number_id, waba: cfg.waba_id }));
      setPref({ horas: (cfg.lembrete_horas ?? []).join(", "), retencao: cfg.retencao_dias, ativo: cfg.ativo });
    }
  }, [cfg]);
  const recarregar = () => qc.invalidateQueries({ queryKey: ["wa-config", barbearia.id] });

  const salvar = async () => {
    setOcupado(true);
    try {
      const r = await salvarFn({ data: { phone_number_id: f.pnid.trim(), waba_id: f.waba.trim(), token: f.token.trim() || undefined } });
      if (!r.ok) toast.error(r.erro ?? "Não foi possível conectar.");
      else {
        toast.success(`Conectado ao número ${r.numero}.`);
        if ("semPermissaoModelos" in r && r.semPermissaoModelos) toast.warning("O token não pode criar modelos. Veja como criar manualmente abaixo.");
        setF({ ...f, token: "" }); recarregar(); qc.invalidateQueries({ queryKey: ["wa-modelos", barbearia.id] });
      }
    } catch { toast.error("Confira os campos e tente de novo."); } finally { setOcupado(false); }
  };
  const testar = async () => {
    setOcupado(true);
    const r = await testarFn().catch(() => ({ ok: false, erro: "Falha ao testar." }) as const);
    setOcupado(false);
    if (r.ok) toast.success(`Conexão ok: ${"numero" in r ? r.numero : ""}`); else toast.error(r.erro ?? "Falhou.");
    recarregar();
  };
  const salvarPref = async () => {
    const horas = pref.horas.split(",").map((s) => parseInt(s.trim(), 10)).filter((n) => n > 0);
    const { data } = await supabase.rpc("wa_salvar_preferencias", { _barbearia_id: barbearia.id, _horas: horas, _retencao: pref.retencao, _ativo: pref.ativo });
    const r = data as { ok: boolean; erro?: string } | null;
    if (r?.ok) { toast.success("Preferências salvas."); recarregar(); } else toast.error(r?.erro ?? "Não foi possível salvar.");
  };
  const copiar = (t: string) => { navigator.clipboard.writeText(t); toast.success("Copiado."); };
  const webhook = `${URL_PUBLICA}/api/public/whatsapp/webhook`;

  return (
    <section className="space-y-4 rounded-2xl border border-border/60 bg-card p-5">
      <div>
        <p className="font-display font-semibold">Conectar WhatsApp</p>
        <p className="text-xs text-muted-foreground">
          {cfg ? `Conectado: ${cfg.numero_exibicao || cfg.phone_number_id}${cfg.verificado_em ? ` · testado em ${new Date(cfg.verificado_em).toLocaleString("pt-BR")}` : ""}` : "Ainda não conectado."}
        </p>
        {cfg?.ultimo_erro && <p className="mt-1 text-xs text-destructive">Último erro: {cfg.ultimo_erro}</p>}
      </div>
      <details className="rounded-xl bg-muted p-3 text-sm">
        <summary className="cursor-pointer font-medium">Passo a passo</summary>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted-foreground">
          <li>Em business.facebook.com, crie ou abra sua conta e o WhatsApp Manager.</li>
          <li>Adicione o número do seu negócio (ele deixa de funcionar no app do WhatsApp comum).</li>
          <li>Copie o <b>ID do número de telefone</b> e o <b>ID da conta do WhatsApp Business</b>.</li>
          <li>Em Configurações do negócio → Usuários do sistema, crie um usuário admin, gere um <b>token permanente</b> com as permissões whatsapp_business_messaging e whatsapp_business_management.</li>
          <li>Cole os três dados abaixo e clique em Conectar. Depois use Testar conexão.</li>
          <li>Os 3 modelos de mensagem são criados automaticamente na sua conta ao salvar. A Meta leva até 48 h para aprovar.</li>
        </ol>
        <div className="mt-3 flex items-center gap-2">
          <code className="min-w-0 flex-1 truncate rounded bg-background px-2 py-1 text-xs">{webhook}</code>
          <Button size="sm" variant="outline" onClick={() => copiar(webhook)}><Copy className="h-3.5 w-3.5" /></Button>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">Endereço do webhook (já configurado no app do Barbrix na Meta).</p>
      </details>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><Label>ID do número (Phone Number ID)</Label><Input value={f.pnid} inputMode="numeric" onChange={(e) => setF({ ...f, pnid: e.target.value })} /></div>
        <div><Label>ID da conta (WABA ID)</Label><Input value={f.waba} inputMode="numeric" onChange={(e) => setF({ ...f, waba: e.target.value })} /></div>
      </div>
      <div><Label>Token permanente</Label><Input type="password" autoComplete="off" value={f.token} placeholder={cfg ? "Guardado com segurança — preencha só para trocar" : ""} onChange={(e) => setF({ ...f, token: e.target.value })} /></div>
      <div className="flex flex-wrap gap-2">
        <Button onClick={salvar} disabled={ocupado}>{cfg ? "Salvar" : "Conectar"}</Button>
        {cfg && <Button variant="outline" onClick={testar} disabled={ocupado}>Testar conexão</Button>}
        {cfg && <Button variant="ghost" onClick={async () => { if (confirm("Desconectar o WhatsApp?")) { await desconectarFn(); recarregar(); } }}>Desconectar</Button>}
      </div>
      {cfg && (
        <div className="space-y-3 border-t border-border/60 pt-4">
          <div className="flex items-center justify-between"><Label>Responder pelo WhatsApp</Label><Switch checked={pref.ativo} onCheckedChange={(v) => setPref({ ...pref, ativo: v })} /></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><Label>Lembretes (horas antes)</Label><Input value={pref.horas} onChange={(e) => setPref({ ...pref, horas: e.target.value })} />
              <p className="mt-1 text-xs text-muted-foreground">Até 2, ex.: 24, 2. O 1º tem os botões Confirmar e Cancelar; o 2º só avisa.</p></div>
            <div><Label>Apagar mensagens após (dias)</Label><Input type="number" min={7} max={3650} value={pref.retencao} onChange={(e) => setPref({ ...pref, retencao: Number(e.target.value) })} /></div>
          </div>
          <Button variant="outline" onClick={salvarPref}>Salvar preferências</Button>
          <ModelosWA barbeariaId={barbearia.id} />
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
