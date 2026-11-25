import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { z } from "zod";
import { CheckCircle2, MessageCircle, Minus, Plus, Search, ShoppingBag, Store } from "lucide-react";
import { categoriasDe, filtrarProdutos, ordenarProdutos, type OrdemLoja } from "@/lib/loja";
import { useCarrinhoLoja } from "@/lib/carrinho-loja";
import { PrecoProduto, SeloEstoque, SelosProduto } from "@/components/loja/preco-produto";
import { useServerFn } from "@tanstack/react-start";
import { Input } from "@/components/ui/input";
import { pedirProdutosPublico } from "@/lib/publico.functions";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { brl } from "@/lib/tipos";
import { useTenant } from "@/lib/tenant";

const buscaSchema = z.object({
  q: fallback(z.string(), "").default(""),
  cat: fallback(z.string(), "").default(""),
  ordem: fallback(z.string(), "padrao").default("padrao"),
});

export const Route = createFileRoute("/b/$slug/loja")({
  validateSearch: zodValidator(buscaSchema),
  head: ({ params }) => ({
    meta: [
      { title: `Loja do estabelecimento — ${params.slug}` },
      {
        name: "description",
        content: "Pomadas, óleos e kits usados pela equipe. Retire na loja ou leve no próximo atendimento.",
      },
      { property: "og:title", content: "Loja do estabelecimento" },
      { property: "og:description", content: "Produtos usados pelos profissionais, prontos para levar." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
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
  const { carrinho, add, limpar } = useCarrinhoLoja(barbearia.slug);
  const [entrega, setEntrega] = useState<"retirar" | "agendamento">("retirar");
  const { q, cat, ordem } = Route.useSearch();
  const navigate = useNavigate({ from: "/b/$slug/loja" });
  const ordemSegura: OrdemLoja = (["padrao", "mais_vendidos", "menor_preco", "promocoes"] as const).find((o) => o === ordem) ?? "padrao";
  const categorias = useMemo(() => categoriasDe(produtos), [produtos]);
  const visiveis = useMemo(() => ordenarProdutos(filtrarProdutos(produtos, q.slice(0, 80), cat), ordemSegura), [produtos, q, cat, ordemSegura]);
  const mudar = (v: Partial<{ q: string; cat: string; ordem: string }>) =>
    navigate({ search: (prev) => ({ ...prev, ...v }), replace: true, resetScroll: false });

  const itens = Object.entries(carrinho).filter(([id]) => produtos.some((p) => p.id === id));
  const total = itens.reduce(
    (s, [id, q]) => s + q * (produtos.find((p) => p.id === id)?.preco ?? 0),
    0,
  );
  const qtd = itens.reduce((n, [, q]) => n + q, 0);
  const rotuloQtd = `${qtd} ${qtd === 1 ? "item" : "itens"}`;
  const [aberto, setAberto] = useState(false);
  const [celular, setCelular] = useState(true);
  const [pulso, setPulso] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const f = () => setCelular(mq.matches);
    f(); mq.addEventListener("change", f);
    return () => mq.removeEventListener("change", f);
  }, []);
  const adicionar = (id: string, max: number) => {
    add(id, 1, max);
    setPulso(true); setTimeout(() => setPulso(false), 400);
    toast.success("Adicionado ao carrinho", { duration: 1500 });
  };

  const painel = (
        <>
          <ul className="mt-4 divide-y divide-border text-sm">
            {itens.map(([id, q]) => {
              const p = produtos.find((x) => x.id === id)!;
              return (
                <li key={id} className="flex items-center justify-between gap-2 py-2.5">
                  <span className="flex min-w-0 items-center">
                    <span className="inline-flex items-center gap-1 rounded-full border border-border">
                      <button className="grid h-7 w-7 place-items-center" aria-label="Menos" onClick={() => add(id, -1)}><Minus className="h-3 w-3" /></button>
                      <span className="w-4 text-center">{q}</span>
                      <button className="grid h-7 w-7 place-items-center disabled:opacity-40" aria-label="Mais" disabled={q >= p.estoque} onClick={() => add(id, 1, p.estoque)}><Plus className="h-3 w-3" /></button>
                    </span>{" "}
                    <span className="ml-2">{p.nome}</span>
                  </span>
                  <span>{brl(q * p.preco)}</span>
                </li>
              );
            })}
          </ul>
          <div className="mt-4 grid gap-2 ">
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
          <div className="mt-4 grid gap-2 ">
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
                setFeito({ numero: r.numero, total: r.total, whatsapp: r.whatsapp }); setAberto(false);
                limpar();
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
        </>
  );

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-8">
    <div className="space-y-8 pb-16 sm:pb-0">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
        <h2 className="font-display text-xl font-bold tracking-tight">Loja do estabelecimento</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Os mesmos produtos que a equipe usa no atendimento.
        </p>
        </div>
        <Button variant="outline" className="relative hidden rounded-full sm:inline-flex lg:hidden" onClick={() => setAberto(true)} aria-label={`Carrinho, ${rotuloQtd}`}>
          <ShoppingBag className="mr-1.5 h-4 w-4" /> Carrinho
          {qtd > 0 && <span className={`ml-2 grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 text-xs text-primary-foreground transition-transform ${pulso ? "scale-125" : ""}`}>{qtd}</span>}
        </Button>
      </div>

      <div className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => mudar({ q: e.target.value })} placeholder="Buscar produto" aria-label="Buscar produto" className="pl-9" />
          </div>
          <select aria-label="Ordenar" value={ordemSegura} onChange={(e) => mudar({ ordem: e.target.value })} className="h-10 rounded-md border border-input bg-background px-3 text-sm">
            <option value="padrao">Destaques</option>
            <option value="mais_vendidos">Mais vendidos</option>
            <option value="menor_preco">Menor preço</option>
            <option value="promocoes">Promoções</option>
          </select>
        </div>
        {categorias.length > 0 && (
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
            {["", ...categorias].map((c) => (
              <button key={c || "todas"} onClick={() => mudar({ cat: c })} className={`shrink-0 rounded-full border px-3 py-1.5 text-sm ${cat === c ? "border-brand bg-brand-soft font-medium" : "border-border"}`}>
                {c || "Todas"}
              </button>
            ))}
          </div>
        )}
      </div>

      {visiveis.length === 0 && (
        <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          Nenhum produto encontrado. <button className="underline" onClick={() => mudar({ q: "", cat: "" })}>Limpar filtros</button>
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {visiveis.map((p) => (
          <div
            key={p.id}
            className="overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-soft)]"
          >
            <Link to="/b/$slug/produto/$produtoId" params={{ slug: barbearia.slug, produtoId: p.id }} className="relative block">
            <img
              src={p.foto}
              alt={p.nome}
              loading="lazy"
              width={600}
              height={400}
              className="h-44 w-full object-cover"
            />
              <div className="absolute left-3 top-3"><SelosProduto p={p} /></div>
            </Link>
            <div className="p-4">
              <div className="flex items-start justify-between gap-2">
                <Link to="/b/$slug/produto/$produtoId" params={{ slug: barbearia.slug, produtoId: p.id }} className="font-display font-semibold hover:underline">{p.nome}</Link>
                <SeloEstoque estoque={p.estoque} />
              </div>
              {p.categoria && <p className="text-xs text-muted-foreground">{p.categoria}</p>}
              <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{p.descricao}</p>
              <div className="mt-4 flex items-end justify-between gap-2">
                <PrecoProduto p={p} />
                {carrinho[p.id] ? (
                  <div className="flex items-center gap-2 rounded-full border border-border p-1">
                    <Button size="icon" variant="ghost" aria-label="Menos" onClick={() => add(p.id, -1)}>
                      <Minus className="h-4 w-4" />
                    </Button>
                    <span className="w-4 text-center text-sm">{carrinho[p.id]}</span>
                    <Button size="icon" variant="ghost" aria-label="Mais" disabled={(carrinho[p.id] ?? 0) >= p.estoque} onClick={() => add(p.id, 1, p.estoque)}>
                      <Plus className="h-4 w-4" />
                    </Button>
                  </div>
                ) : (
                  <Button className="rounded-full" disabled={p.estoque <= 0} onClick={() => adicionar(p.id, p.estoque)}>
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

    </div>

      <aside className="hidden lg:sticky lg:top-4 lg:block" aria-label="Carrinho">
        <section className="rounded-3xl border border-border bg-card p-5 shadow-[var(--shadow-lift)]">
          <h3 className="font-display text-lg font-semibold">Seu carrinho {qtd > 0 && <span className="text-sm font-normal text-muted-foreground">· {rotuloQtd}</span>}</h3>
          {itens.length === 0 ? <p className="mt-6 py-6 text-center text-sm text-muted-foreground"><ShoppingBag className="mx-auto mb-2 h-8 w-8 opacity-40" />Seu carrinho está vazio.</p> : painel}
        </section>
      </aside>

      {itens.length > 0 && !feito && (
        <div className="fixed inset-x-0 bottom-[calc(3.75rem+env(safe-area-inset-bottom))] z-30 flex items-center justify-between gap-3 border-t border-border bg-background/95 px-4 py-2 backdrop-blur sm:hidden">
          <div className="min-w-0 text-sm leading-tight">
            <p className={`font-semibold transition-transform ${pulso ? "scale-105" : ""}`}>{rotuloQtd}</p>
            <p className="text-muted-foreground">{brl(total)}</p>
          </div>
          <Button size="sm" className="shrink-0 rounded-full" onClick={() => setAberto(true)}>Ver carrinho</Button>
        </div>
      )}

      <Sheet open={aberto} onOpenChange={setAberto}>
        <SheetContent side={celular ? "bottom" : "right"} className={celular ? "max-h-[88vh] overflow-y-auto rounded-t-3xl" : "w-full overflow-y-auto sm:max-w-md"}>
          <SheetHeader><SheetTitle>Seu carrinho · {rotuloQtd}</SheetTitle></SheetHeader>
          <div className="px-1 pb-4">
            {itens.length === 0 ? <p className="py-10 text-center text-sm text-muted-foreground">Seu carrinho está vazio.</p> : painel}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
