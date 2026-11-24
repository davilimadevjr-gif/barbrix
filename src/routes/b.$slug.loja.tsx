import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { CheckCircle2, MessageCircle, Minus, Plus, ShoppingBag, Store } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { Input } from "@/components/ui/input";
import { pedirProdutosPublico } from "@/lib/publico.functions";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { brl } from "@/lib/tipos";
import { useTenant } from "@/lib/tenant";

export const Route = createFileRoute("/b/$slug/loja")({
  head: ({ params }) => ({
    meta: [
      { title: `Loja do estabelecimento — ${params.slug}` },
      {
        name: "description",
        content: "Pomadas, óleos e kits usados pela equipe. Retire na loja ou leve no próximo atendimento.",
      },
      { property: "og:title", content: "Loja do estabelecimento" },
      { property: "og:description", content: "Produtos usados pelos profissionais, prontos para levar." },
    ],
  }),
  component: Loja,
});

function Loja() {
  const { produtos, barbearia } = useTenant();
  const pedir = useServerFn(pedirProdutosPublico);
  const [cliente, setCliente] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [feito, setFeito] = useState<{ numero: number; total: number; whatsapp: string } | null>(null);
  const [carrinho, setCarrinho] = useState<Record<string, number>>({});
  const [entrega, setEntrega] = useState<"retirar" | "agendamento">("retirar");

  const add = (id: string, delta: number) =>
    setCarrinho((c) => {
      const q = (c[id] ?? 0) + delta;
      const novo = { ...c };
      if (q <= 0) delete novo[id];
      else novo[id] = q;
      return novo;
    });

  const itens = Object.entries(carrinho);
  const total = itens.reduce(
    (s, [id, q]) => s + q * (produtos.find((p) => p.id === id)?.preco ?? 0),
    0,
  );

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-xl font-bold tracking-tight">Loja do estabelecimento</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Os mesmos produtos que a equipe usa no atendimento.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {produtos.map((p) => (
          <div
            key={p.id}
            className="overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-soft)]"
          >
            <img
              src={p.foto}
              alt={p.nome}
              loading="lazy"
              width={600}
              height={400}
              className="h-44 w-full object-cover"
            />
            <div className="p-4">
              <div className="flex items-start justify-between gap-2">
                <p className="font-display font-semibold">{p.nome}</p>
                {p.estoque <= 0 ? <Badge variant="secondary">Esgotado</Badge> : p.estoque <= 5 && <Badge variant="destructive">Últimas {p.estoque}</Badge>}
              </div>
              <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{p.descricao}</p>
              <div className="mt-4 flex items-center justify-between">
                <span className="font-display text-lg font-bold">{brl(p.preco)}</span>
                {carrinho[p.id] ? (
                  <div className="flex items-center gap-2 rounded-full border border-border p-1">
                    <Button size="icon" variant="ghost" aria-label="Menos" onClick={() => add(p.id, -1)}>
                      <Minus className="h-4 w-4" />
                    </Button>
                    <span className="w-4 text-center text-sm">{carrinho[p.id]}</span>
                    <Button size="icon" variant="ghost" aria-label="Mais" disabled={(carrinho[p.id] ?? 0) >= p.estoque} onClick={() => add(p.id, 1)}>
                      <Plus className="h-4 w-4" />
                    </Button>
                  </div>
                ) : (
                  <Button className="rounded-full" disabled={p.estoque <= 0} onClick={() => add(p.id, 1)}>
                    <ShoppingBag className="mr-1.5 h-4 w-4" /> Adicionar
                  </Button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {feito && (
        <section className="rounded-3xl border border-border bg-card p-6 text-center shadow-[var(--shadow-lift)]">
          <CheckCircle2 className="mx-auto h-10 w-10 text-brand" />
          <h3 className="mt-2 font-display text-lg font-semibold">Pedido #{feito.numero} recebido!</h3>
          <p className="mt-1 text-sm text-muted-foreground">Total {brl(feito.total)}. O estabelecimento já foi avisado e separa seus produtos.</p>
          {feito.whatsapp && (
            <Button asChild variant="outline" className="mt-4 rounded-full">
              <a href={`https://wa.me/${feito.whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(`Olá! Fiz o pedido #${feito.numero} pela loja.`)}`} target="_blank" rel="noreferrer">
                <MessageCircle className="mr-1.5 h-4 w-4" /> Falar no WhatsApp
              </a>
            </Button>
          )}
        </section>
      )}

      {itens.length > 0 && (
        <section className="rounded-3xl border border-border bg-card p-6 shadow-[var(--shadow-lift)]">
          <h3 className="font-display text-lg font-semibold">Seu carrinho</h3>
          <ul className="mt-4 divide-y divide-border text-sm">
            {itens.map(([id, q]) => {
              const p = produtos.find((x) => x.id === id)!;
              return (
                <li key={id} className="flex justify-between py-2.5">
                  <span>
                    {q}× {p.nome}
                  </span>
                  <span>{brl(q * p.preco)}</span>
                </li>
              );
            })}
          </ul>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {(
              [
                { key: "retirar", label: "Retirar no estabelecimento", icon: Store },
                { key: "agendamento", label: "Levar no próximo atendimento", icon: ShoppingBag },
              ] as const
            ).map((o) => (
              <button
                key={o.key}
                onClick={() => setEntrega(o.key)}
                className={`flex items-center gap-2 rounded-xl border p-3 text-sm ${
                  entrega === o.key ? "border-brand bg-brand-soft" : "border-border"
                }`}
              >
                <o.icon className="h-4 w-4" /> {o.label}
              </button>
            ))}
          </div>
          <div className="mt-4 flex items-center justify-between font-display text-lg font-bold">
            <span>Total</span>
            <span>{brl(total)}</span>
          </div>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <Input placeholder="Seu nome" value={cliente} onChange={(e) => setCliente(e.target.value)} aria-label="Seu nome" autoComplete="name" />
            <Input placeholder="WhatsApp com DDD" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} aria-label="WhatsApp" inputMode="tel" autoComplete="tel" />
          </div>
          <Button
            size="lg"
            className="mt-4 w-full rounded-full"
            disabled={enviando}
            onClick={async () => {
              if (cliente.trim().length < 2 || whatsapp.replace(/\D/g, "").length < 10) { toast.error("Informe seu nome e WhatsApp com DDD."); return; }
              setEnviando(true);
              try {
                const r = await pedir({ data: { slug: barbearia.slug, itens: itens.map(([produto_id, quantidade]) => ({ produto_id, quantidade })), cliente, whatsapp, entrega } });
                if (!r.ok) { toast.error(r.erro); return; }
                setFeito({ numero: r.numero, total: r.total, whatsapp: r.whatsapp });
                setCarrinho({});
              } catch {
                toast.error("Não foi possível registrar o pedido. Tente de novo.");
              } finally {
                setEnviando(false);
              }
            }}
          >
            {enviando ? "Enviando..." : "Finalizar pedido"}
          </Button>
          <p className="mt-2 text-center text-xs text-muted-foreground">Pagamento no estabelecimento, na retirada.</p>
        </section>
      )}
    </div>
  );
}