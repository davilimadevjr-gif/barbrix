import { createFileRoute, Link } from "@tanstack/react-router";
import { formatarTelefone } from "@/lib/telefone";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bot, Send, UserRound } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/painel/page-header";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { useTenant } from "@/lib/tenant";
import { responderConversa } from "@/lib/whatsapp.functions";
import { AvisoPagamentoWA } from "@/components/painel/aviso-pagamento-wa";

export const Route = createFileRoute("/painel/conversas")({
  head: () => ({
    meta: [
      { title: "Conversas — Barbrix" },
      { name: "description", content: "Caixa de conversas do WhatsApp do estabelecimento, com respostas da equipe e da IA." },
      { property: "og:title", content: "Conversas — Barbrix" },
      { property: "og:description", content: "Converse com clientes pelo WhatsApp direto do painel." },
    ],
  }),
  component: Conversas,
});

interface Conv { id: string; telefone: string; status: string; motivo_handoff: string | null; handoff_visto: boolean; ultima_msg_em: string; ultima_msg_cliente_em: string | null }
interface Msg { id: string; papel: string; conteudo: string; created_at: string; status_entrega: string | null; erro_envio: string | null }

function selo(c: Conv) {
  if (c.status === "humano" && !c.handoff_visto) return <Badge variant="destructive">Aguardando</Badge>;
  if (c.status === "humano") return <Badge variant="outline">Humano</Badge>;
  if (c.status === "encerrada") return <Badge variant="secondary">Encerrada</Badge>;
  return <Badge variant="secondary">IA</Badge>;
}
const hora = (s: string) => new Date(s).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

function Conversas() {
  const { barbearia } = useTenant();
  const [sel, setSel] = useState<string | null>(null);
  const { data: lista = [], refetch: recarregarLista } = useQuery({
    queryKey: ["wa-conversas", barbearia.id],
    refetchInterval: 5000,
    queryFn: async () =>
      ((await supabase.from("conversas").select("id, telefone, status, motivo_handoff, handoff_visto, ultima_msg_em, ultima_msg_cliente_em")
        .eq("barbearia_id", barbearia.id).eq("canal", "whatsapp").order("ultima_msg_em", { ascending: false }).limit(100)).data ?? []) as Conv[],
  });
  const atual = lista.find((c) => c.id === sel) ?? null;
  return (
    <div className="space-y-6">
      <PageHeader titulo="Conversas" sub="Mensagens do WhatsApp. Com o número na plataforma da Meta, a equipe responde por aqui." />
      <AvisoPagamentoWA barbeariaId={barbearia.id} />
      <div className="grid min-h-[34rem] gap-4 lg:grid-cols-[20rem_1fr]">
        <ul className="divide-y divide-border overflow-y-auto rounded-2xl border border-border/60 bg-card" style={{ maxHeight: "40rem" }}>
          {lista.length === 0 && (
            <li className="p-6 text-sm text-muted-foreground">
              Nenhuma conversa ainda. <Link to="/painel/atendente" className="underline">Conecte o WhatsApp</Link> no Atendente IA.
            </li>
          )}
          {lista.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => setSel(c.id)} className={`flex w-full items-center gap-2 px-4 py-3 text-left hover:bg-muted ${sel === c.id ? "bg-muted" : ""}`}>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{formatarTelefone(c.telefone)}</p>
                  <p className="truncate text-xs text-muted-foreground">{hora(c.ultima_msg_em)}{c.motivo_handoff ? ` · ${c.motivo_handoff}` : ""}</p>
                </div>
                {selo(c)}
              </button>
            </li>
          ))}
        </ul>
        {atual ? <Thread conv={atual} aoMudar={recarregarLista} /> : (
          <div className="flex items-center justify-center rounded-2xl border border-border/60 bg-card p-6 text-sm text-muted-foreground">Escolha uma conversa.</div>
        )}
      </div>
    </div>
  );
}

function Thread({ conv, aoMudar }: { conv: Conv; aoMudar: () => void }) {
  const responder = useServerFn(responderConversa);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const fim = useRef<HTMLDivElement>(null);
  const { data: msgs = [], refetch } = useQuery({
    queryKey: ["wa-msgs", conv.id],
    refetchInterval: 4000,
    queryFn: async () =>
      ((await supabase.from("mensagens").select("id, papel, conteudo, created_at, status_entrega, erro_envio").eq("conversa_id", conv.id).order("created_at")).data ?? []) as Msg[],
  });
  useEffect(() => { fim.current?.scrollIntoView({ block: "nearest" }); }, [msgs.length]);
  useEffect(() => {
    if (conv.status === "humano" && !conv.handoff_visto) supabase.rpc("ia_painel_conversa", { _id: conv.id, _acao: "visto" }).then(aoMudar);
  }, [conv.id, conv.status, conv.handoff_visto, aoMudar]);
  const foraJanela = !conv.ultima_msg_cliente_em || Date.now() - new Date(conv.ultima_msg_cliente_em).getTime() >= 24 * 3600_000;

  const enviar = async (retomada = false) => {
    setEnviando(true);
    try {
      const r = await responder({ data: { conversa_id: conv.id, texto: retomada ? undefined : texto.trim(), retomada } });
      if (!r.ok) toast.error(r.erro ?? "Não foi possível enviar.");
      else { setTexto(""); toast.success(retomada ? "Modelo de retomada enviado." : "Enviado."); }
    } catch { toast.error("Não foi possível enviar agora."); }
    finally { setEnviando(false); refetch(); aoMudar(); }
  };
  const devolver = async () => { await supabase.rpc("ia_painel_conversa", { _id: conv.id, _acao: "devolver_ia" }); aoMudar(); toast.success("A IA volta a responder."); };

  return (
    <section className="flex flex-col rounded-2xl border border-border/60 bg-card">
      <div className="flex flex-wrap items-center gap-2 border-b border-border/60 p-4">
        <p className="mr-auto font-display font-semibold">{formatarTelefone(conv.telefone)}</p>
        {selo(conv)}
        {conv.status === "humano" && <Button size="sm" variant="outline" onClick={devolver}><Bot className="h-4 w-4" /> Devolver para a IA</Button>}
      </div>
      <div className="flex-1 space-y-2 overflow-y-auto p-4" style={{ maxHeight: "28rem" }}>
        {msgs.filter((m) => m.papel !== "sistema").map((m) => (
          <div key={m.id} className={`flex ${m.papel === "cliente" ? "justify-start" : "justify-end"}`}>
            <div className={`max-w-[80%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm ${m.papel === "cliente" ? "bg-muted" : "bg-primary text-primary-foreground"}`}>
              {m.papel === "humano" ? <UserRound className="mr-1 inline h-3 w-3" /> : m.papel === "ia" ? <Bot className="mr-1 inline h-3 w-3" /> : null}
              {m.conteudo}
              <p className="mt-1 text-[10px] opacity-70">
                {hora(m.created_at)}{m.papel !== "cliente" && m.status_entrega ? ` · ${({ aceita: "enviada", sent: "enviada", delivered: "entregue", read: "lida", failed: "falhou", falhou: "falhou" } as Record<string, string>)[m.status_entrega] ?? m.status_entrega}` : ""}
                {m.erro_envio ? ` · ${m.erro_envio}` : ""}
              </p>
            </div>
          </div>
        ))}
        <div ref={fim} />
      </div>
      {foraJanela ? (
        <div className="space-y-2 border-t border-border/60 p-3 text-sm">
          <p className="text-muted-foreground">Passaram mais de 24 horas desde a última mensagem do cliente. O WhatsApp só permite enviar um modelo aprovado.</p>
          <Button onClick={() => enviar(true)} disabled={enviando}>Enviar modelo de retomada</Button>
        </div>
      ) : (
        <form className="flex gap-2 border-t border-border/60 p-3" onSubmit={(e) => { e.preventDefault(); if (texto.trim()) enviar(); }}>
          <Textarea rows={2} value={texto} maxLength={4000} placeholder="Responder como equipe (a IA pausa nesta conversa)…" onChange={(e) => setTexto(e.target.value)} disabled={enviando} />
          <Button type="submit" disabled={enviando || !texto.trim()} aria-label="Enviar"><Send className="h-4 w-4" /></Button>
        </form>
      )}
    </section>
  );
}
