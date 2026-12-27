import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowLeft, Minus, Plus, Share2, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useTenant } from "@/lib/tenant";
import { useCarrinhoLoja } from "@/lib/carrinho-loja";
import { PrecoProduto, SeloEstoque, SelosProduto } from "@/components/loja/preco-produto";
import { brl } from "@/lib/tipos";


export const Route = createFileRoute("/b/$slug/produto/$produtoId")({
  head: ({ params, matches }) => {
    const cat = (matches.find((m) => (m.routeId as string) === "/b/$slug")?.loaderData as { catalogo?: { barbearia: { nome: string }; produtos: { id: string; nome: string; descricao: string; foto: string; preco: number }[] } } | undefined)?.catalogo;
    const p = cat?.produtos.find((x) => x.id === params.produtoId);
    const titulo = p ? `${p.nome} — ${brl(Number(p.preco))} | ${cat?.barbearia.nome}` : "Produto da loja";
    const desc = p?.descricao || "Produto disponível na loja do estabelecimento.";
    const url = `${import.meta.env["VITE_APP_URL"]}/b/${params.slug}/produto/${params.produtoId}`;
    const img = p?.foto?.startsWith("https://") ? p.foto : null;
    return {
      meta: [
        { title: titulo },
        { name: "description", content: desc },
        { property: "og:title", content: titulo },
        { property: "og:description", content: desc },
        { property: "og:type", content: "product" },
        { property: "og:url", content: url },
        { name: "twitter:card", content: img ? "summary_large_image" : "summary" },
        ...(img ? [{ property: "og:image", content: img }, { name: "twitter:image", content: img }] : []),
      ],
      links: [{ rel: "canonical", href: url }],
    };
  },
  component: PaginaProduto,
});

function PaginaProduto() {
  const { produtoId, slug } = Route.useParams();
  const { produtos } = useTenant();
  const { carrinho, add } = useCarrinhoLoja(slug);
  const p = produtos.find((x) => x.id === produtoId);
  const [foto, setFoto] = useState(0);
  if (!p) {
    return (
      <div className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
        Produto não encontrado. <Link to="/b/$slug/loja" params={{ slug }} search={{ q: "", cat: "", ordem: "padrao" }} className="underline">Voltar à loja</Link>
      </div>
    );
  }
  const fotos = [p.foto, ...(p.fotos ?? [])].filter(Boolean);
  const qtd = carrinho[p.id] ?? 0;
  const relacionados = produtos.filter((x) => x.id !== p.id && (p.categoria ? x.categoria === p.categoria : true)).slice(0, 4);
  const compartilhar = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: p.nome, url });
      else { await navigator.clipboard.writeText(url); toast.success("Link copiado"); }
    } catch { /* cancelado */ }
  };

  return (
    <div className="space-y-8">
      <Link to="/b/$slug/loja" params={{ slug }} search={{ q: "", cat: "", ordem: "padrao" }} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Voltar à loja
      </Link>
      <div className="grid gap-6 md:grid-cols-2">
        <div className="space-y-2">
          <div className="relative overflow-hidden rounded-2xl border border-border bg-muted">
            {fotos[foto] ? <img src={fotos[foto]} alt={p.nome} width={800} height={800} className="aspect-square w-full object-cover" /> : <div className="aspect-square" />}
            <div className="absolute left-3 top-3"><SelosProduto p={p} /></div>
          </div>
          {fotos.length > 1 && (
            <div className="flex gap-2 overflow-x-auto">
              {fotos.map((f, i) => (
                <button key={f + i} onClick={() => setFoto(i)} aria-label={`Foto ${i + 1}`} className={`h-16 w-16 shrink-0 overflow-hidden rounded-lg border-2 ${i === foto ? "border-brand" : "border-transparent"}`}>
                  <img src={f} alt="" loading="lazy" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="space-y-4">
          {p.categoria && <p className="text-xs uppercase tracking-wide text-muted-foreground">{p.categoria}</p>}
          <div className="flex items-start justify-between gap-3">
            <h2 className="font-display text-2xl font-bold tracking-tight">{p.nome}</h2>
            <SeloEstoque estoque={p.estoque} />
          </div>
          <PrecoProduto p={p} grande />
          {p.descricao && <p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground">{p.descricao}</p>}
          <div className="flex flex-wrap items-center gap-3">
            {qtd > 0 ? (
              <div className="flex items-center gap-2 rounded-full border border-border p-1">
                <Button size="icon" variant="ghost" aria-label="Menos" onClick={() => add(p.id, -1)}><Minus className="h-4 w-4" /></Button>
                <span className="w-5 text-center text-sm">{qtd}</span>
                <Button size="icon" variant="ghost" aria-label="Mais" disabled={qtd >= p.estoque} onClick={() => add(p.id, 1, p.estoque)}><Plus className="h-4 w-4" /></Button>
              </div>
            ) : (
              <Button size="lg" className="rounded-full" disabled={p.estoque <= 0} onClick={() => add(p.id, 1, p.estoque)}>
                <ShoppingBag className="mr-1.5 h-4 w-4" /> {p.estoque <= 0 ? "Esgotado" : "Adicionar ao carrinho"}
              </Button>
            )}
            <Button variant="outline" className="rounded-full" onClick={compartilhar}><Share2 className="mr-1.5 h-4 w-4" /> Compartilhar</Button>
          </div>
          {qtd > 0 && (
            <Button asChild variant="secondary" className="w-full rounded-full">
              <Link to="/b/$slug/loja" params={{ slug }} search={{ q: "", cat: "", ordem: "padrao" }}>Ver carrinho e finalizar</Link>
            </Button>
          )}
        </div>
      </div>
      {relacionados.length > 0 && (
        <section>
          <h3 className="font-display text-lg font-semibold">Você também pode gostar</h3>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {relacionados.map((r) => (
              <Link key={r.id} to="/b/$slug/produto/$produtoId" params={{ slug, produtoId: r.id }} onClick={() => setFoto(0)} className="overflow-hidden rounded-xl border border-border bg-card">
                {r.foto ? <img src={r.foto} alt={r.nome} loading="lazy" className="aspect-square w-full object-cover" /> : <div className="aspect-square bg-muted" />}
                <div className="p-2">
                  <p className="truncate text-sm font-medium">{r.nome}</p>
                  <PrecoProduto p={r} />
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
