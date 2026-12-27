import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bot, RotateCcw, Send, UserRound } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/painel/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { useTenant } from "@/lib/tenant";
import { useSituacao } from "@/lib/assinatura";
import { simularMensagem } from "@/lib/atendente.functions";
import { ConexaoWhatsApp, DadosDoCliente, MetricasIA } from "@/components/painel/whatsapp-conexao";

export const Route = createFileRoute("/painel/atendente")({
  head: () => ({
    meta: [
      { title: "Atendente IA — Marrqá" },
      { name: "description", content: "Configure o Atendente IA do estabelecimento e teste no simulador de conversa." },
      { property: "og:title", content: "Atendente IA — Marrqá" },
      { property: "og:description", content: "Personalidade, regras e simulador do Atendente IA." },
    ],
  }),
  component: Atendente,
});

const FALHAS = ["", "buscar_horarios", "listar_servicos", "criar_agendamento", "cancelar_agendamento"];

function Atendente() {
  const { barbearia } = useTenant();
  const qc = useQueryClient();
  const { data: situacao } = useSituacao(barbearia.id);
  const limite = (situacao?.limites as { ia_conversas_mes?: number } | undefined)?.ia_conversas_mes;

  const { data: cfg } = useQuery({
    queryKey: ["ia-config", barbearia.id],
    queryFn: async () => (await supabase.from("ia_config").select("*").eq("barbearia_id", barbearia.id).maybeSingle()).data,
  });
  const { data: uso } = useQuery({
    queryKey: ["ia-uso", barbearia.id],
    queryFn: async () =>
      (await supabase.from("ia_uso_mensal").select("*").eq("barbearia_id", barbearia.id).order("mes", { ascending: false }).limit(1).maybeSingle()).data,
  });

  const [f, setF] = useState({ ativo: false, nome: "Bia", tom: "descontraído", saudacao: "", regras: "", handoff: "" });
  useEffect(() => {
    if (cfg)
      setF({ ativo: cfg.ativo, nome: cfg.nome_atendente, tom: cfg.tom, saudacao: cfg.saudacao, regras: cfg.regras_extras, handoff: cfg.mensagem_handoff });
  }, [cfg]);

  const salvar = async (n = f) => {
    const { data, error } = await supabase.rpc("ia_salvar_config", {
      _barbearia_id: barbearia.id, _ativo: n.ativo, _nome: n.nome, _tom: n.tom, _saudacao: n.saudacao, _regras: n.regras, _handoff: n.handoff,
    });
    const r = data as { ok: boolean; erro?: string } | null;
    if (error || !r?.ok) { setF((x) => ({ ...x, ativo: !!cfg?.ativo })); toast.error(r?.erro ?? "Não foi possível salvar."); return; }
    toast.success(n.ativo === !!cfg?.ativo ? "Atendente salvo." : n.ativo ? "Atendente ligado." : "Atendente desligado.");
    qc.invalidateQueries({ queryKey: ["ia-config", barbearia.id] });
  };

  return (
    <div className="space-y-6">
      <PageHeader titulo="Atendente IA" sub="Atende clientes, mostra horários livres e agenda sozinho. Teste aqui antes de ligar ao WhatsApp." />
      <ConexaoWhatsApp />
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-4 rounded-2xl border border-border/60 bg-card p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-display font-semibold">Atendente ligado</p>
              <p className="text-xs text-muted-foreground">
                Conversas este mês: {uso?.conversas ?? 0}
                {limite != null ? ` de ${limite}` : ""}
              </p>
              {cfg !== undefined && !cfg?.ativo && <p role="status" className="mt-1 text-xs text-destructive">Desligado: a IA não responde a ninguém no WhatsApp.</p>}
            </div>
            <Switch aria-label="Atendente ligado" checked={f.ativo} onCheckedChange={(v) => { const n = { ...f, ativo: v }; setF(n); void salvar(n); }} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><Label>Nome do atendente</Label><Input value={f.nome} maxLength={40} onChange={(e) => setF({ ...f, nome: e.target.value })} /></div>
            <div><Label>Tom</Label><Input value={f.tom} maxLength={40} placeholder="descontraído, formal…" onChange={(e) => setF({ ...f, tom: e.target.value })} /></div>
          </div>
          <div><Label>Saudação</Label><Textarea rows={2} maxLength={500} value={f.saudacao} onChange={(e) => setF({ ...f, saudacao: e.target.value })} /></div>
          <div>
            <Label>Regras extras</Label>
            <Textarea rows={6} maxLength={4000} value={f.regras} placeholder="Formas de pagamento, estacionamento, políticas, perguntas frequentes…" onChange={(e) => setF({ ...f, regras: e.target.value })} />
          </div>
          <div><Label>Mensagem ao passar para a equipe</Label><Textarea rows={2} maxLength={500} value={f.handoff} onChange={(e) => setF({ ...f, handoff: e.target.value })} /></div>
          <Button onClick={() => void salvar()}>Salvar</Button>
        </section>
        <Simulador ativo={!!cfg?.ativo} />
      </div>
      <MetricasIA />
      <DadosDoCliente />
    </div>
  );
}

interface Linha { papel: string; conteudo: string }

function Simulador({ ativo }: { ativo: boolean }) {
  const { barbearia } = useTenant();
  const enviarFn = useServerFn(simularMensagem);
  const [telefone, setTelefone] = useState("85900000001");
  const [texto, setTexto] = useState("");
  const [falha, setFalha] = useState("");
  const [enviando, setEnviando] = useState(false);
  const fim = useRef<HTMLDivElement>(null);

  const { data: conversa, refetch } = useQuery({
    queryKey: ["sim-conversa", barbearia.id, telefone],
    queryFn: async () => {
      const tel = telefone.replace(/\D/g, "");
      const { data: c } = await supabase.from("conversas").select("*").eq("barbearia_id", barbearia.id).eq("canal", "simulador")
        .eq("telefone", tel).neq("status", "encerrada").order("ultima_msg_em", { ascending: false }).limit(1).maybeSingle();
      if (!c) return null;
      const { data: m } = await supabase.from("mensagens").select("papel, conteudo").eq("conversa_id", c.id).order("created_at");
      return { ...c, mensagens: (m ?? []) as Linha[] };
    },
  });
  // só dentro do chat: scrollIntoView arrastava a página inteira ao abrir
  useEffect(() => { const c = fim.current?.parentElement; if (c) c.scrollTop = c.scrollHeight; }, [conversa?.mensagens?.length]);

  const enviar = async () => {
    const t = texto.trim();
    if (!t) return;
    setEnviando(true);
    setTexto("");
    try {
      const r = await enviarFn({ data: { telefone, texto: t, falharFerramenta: falha || undefined } });
      if (!r.ok) toast.error(r.erro ?? "Não foi possível responder.");
    } catch {
      toast.error("Não foi possível responder agora.");
    } finally {
      setEnviando(false);
      refetch();
    }
  };

  const acao = async (a: "encerrar" | "devolver_ia") => {
    if (!conversa) return;
    await supabase.rpc("ia_painel_conversa", { _id: conversa.id, _acao: a });
    refetch();
  };

  return (
    <section className="flex min-h-[32rem] flex-col rounded-2xl border border-border/60 bg-card">
      <div className="flex flex-wrap items-center gap-2 border-b border-border/60 p-4">
        <p className="mr-auto font-display font-semibold">Simulador</p>
        {conversa && <Badge variant={conversa.status === "humano" ? "destructive" : "secondary"}>{conversa.status === "humano" ? "Com a equipe" : "IA"}</Badge>}
        {conversa?.status === "humano" && <Button size="sm" variant="outline" onClick={() => acao("devolver_ia")}><Bot className="h-4 w-4" /> Devolver à IA</Button>}
        <Button size="sm" variant="ghost" onClick={() => acao("encerrar")} disabled={!conversa}><RotateCcw className="h-4 w-4" /> Nova conversa</Button>
      </div>
      <div className="grid gap-2 border-b border-border/60 p-4 sm:grid-cols-2">
        <div><Label className="text-xs">Telefone do cliente (teste)</Label><Input value={telefone} onChange={(e) => setTelefone(e.target.value)} /></div>
        <div>
          <Label className="text-xs">Derrubar ferramenta (teste)</Label>
          <select className="h-11 w-full rounded-lg border border-input bg-card px-3.5 text-sm" value={falha} onChange={(e) => setFalha(e.target.value)}>
            {FALHAS.map((x) => <option key={x} value={x}>{x || "Nenhuma"}</option>)}
          </select>
        </div>
      </div>
      <div className="flex-1 space-y-2 overflow-y-auto p-4" style={{ maxHeight: "28rem" }}>
        {!ativo && <p className="text-sm text-muted-foreground">Ligue e salve o atendente para testar.</p>}
        {conversa?.motivo_handoff && conversa.status === "humano" && (
          <p className="rounded-lg bg-muted p-2 text-xs text-muted-foreground">Encaminhado à equipe: {conversa.motivo_handoff}</p>
        )}
        {conversa?.mensagens.filter((m) => m.papel !== "sistema").map((m, i) => (
          <div key={i} className={`flex ${m.papel === "cliente" ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[80%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm ${m.papel === "cliente" ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
              {m.papel === "humano" && <UserRound className="mr-1 inline h-3 w-3" />}
              {m.conteudo}
            </div>
          </div>
        ))}
        {enviando && <p className="text-xs text-muted-foreground">Digitando…</p>}
        <div ref={fim} />
      </div>
      <form className="flex gap-2 border-t border-border/60 p-3" onSubmit={(e) => { e.preventDefault(); enviar(); }}>
        <Input value={texto} maxLength={1000} placeholder="Escreva como se fosse o cliente…" onChange={(e) => setTexto(e.target.value)} disabled={enviando} />
        <Button type="submit" disabled={enviando || !texto.trim()} aria-label="Enviar"><Send className="h-4 w-4" /></Button>
      </form>
    </section>
  );
}
