import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { MessageCircle, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { brl } from "@/lib/tipos";
import { formatarTelefone } from "@/lib/telefone";
import { camposEtapa, ETAPAS_LOJA, etapaAtual, proximaEtapa, type EtapaLoja } from "@/lib/loja";

interface PedidoLoja {
  id: string; numero: number; cliente: string; cliente_whatsapp: string; status: string; etapa: string | null;
  entrega: string | null; total: number; created_at: string; lido: boolean;
  pedido_itens: { quantidade: number; preco: number; produtos: { nome: string } | null }[];
}

export function PedidosLoja({ barbeariaId, aoMudar }: { barbeariaId: string; aoMudar?: () => void }) {
  const { data: pedidos = [], refetch } = useQuery({
    queryKey: ["pedidos-loja", barbeariaId],
    refetchInterval: 20_000,
    queryFn: async () =>
      ((await supabase.from("pedidos")
        .select("id, numero, cliente, cliente_whatsapp, status, etapa, entrega, total, created_at, lido, pedido_itens(quantidade, preco, produtos(nome))")
        .eq("barbearia_id", barbeariaId).eq("origem", "loja").order("created_at", { ascending: false }).limit(50)).data ?? []) as unknown as PedidoLoja[],
  });

  const naoLidos = pedidos.filter((p) => !p.lido).map((p) => p.id);
  useEffect(() => {
    if (naoLidos.length === 0) return;
    void supabase.from("pedidos").update({ lido: true }).in("id", naoLidos);
  }, [naoLidos.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps

  const mudar = async (p: PedidoLoja, e: EtapaLoja) => {
    const { error } = await supabase.from("pedidos").update(camposEtapa(e)).eq("id", p.id);
    if (error) { toast.error(error.message); return; }
    toast.success(`Pedido #${p.numero}: ${ETAPAS_LOJA.find((x) => x.id === e)?.nome}`);
    await refetch();
    aoMudar?.();
  };

  const abertos = pedidos.filter((p) => !["entregue", "cancelado"].includes(etapaAtual(p)));
  return (
    <section aria-label="Pedidos da loja" className="mb-6 rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-display text-lg font-semibold"><ShoppingBag className="h-5 w-5" /> Pedidos da loja</h2>
        <Badge variant="secondary">{abertos.length} em aberto</Badge>
      </div>
      {pedidos.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">Nenhum pedido ainda. Quando um cliente comprar na sua página, ele aparece aqui.</p>
      ) : (
        <ul className="mt-4 divide-y divide-border">
          {pedidos.map((p) => {
            const e = etapaAtual(p);
            const prox = proximaEtapa(e);
            const fone = p.cliente_whatsapp.replace(/\D/g, "");
            return (
              <li key={p.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="font-medium">#{p.numero} · {p.cliente} <span className="font-normal text-muted-foreground">· {brl(Number(p.total))}</span></p>
                  <p className="truncate text-sm text-muted-foreground">
                    {p.pedido_itens.map((i) => `${i.quantidade}× ${i.produtos?.nome ?? "Produto"}`).join(", ")}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {new Date(p.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })} · {p.entrega === "agendamento" ? "Levar no próximo atendimento" : "Retirar no local"} · {formatarTelefone(p.cliente_whatsapp)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={e === "cancelado" ? "destructive" : e === "entregue" ? "secondary" : "default"}>{ETAPAS_LOJA.find((x) => x.id === e)?.nome}</Badge>
                  {prox && <Button size="sm" className="rounded-full" onClick={() => mudar(p, prox)}>Marcar {ETAPAS_LOJA.find((x) => x.id === prox)?.nome.toLowerCase()}</Button>}
                  {prox && <Button size="sm" variant="ghost" onClick={() => mudar(p, "cancelado")}>Cancelar</Button>}
                  {fone && (
                    <Button size="sm" variant="outline" asChild>
                      <a href={`https://wa.me/${fone}?text=${encodeURIComponent(`Olá ${p.cliente}! Sobre seu pedido #${p.numero}: ${e === "pronto" ? "já está pronto para retirar." : ""}`)}`} target="_blank" rel="noreferrer" aria-label="Falar no WhatsApp"><MessageCircle className="h-4 w-4" /></a>
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
