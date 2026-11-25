import { Flame, Timer } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { brl, type Produto } from "@/lib/tipos";
import { descontoPercentual, emPromocao, textoFimPromocao } from "@/lib/loja";

export function PrecoProduto({ p, grande = false }: { p: Produto & { promocao_fim?: string | null }; grande?: boolean }) {
  const promo = emPromocao(p);
  return (
    <div className="flex flex-col">
      {promo && <span className="text-xs text-muted-foreground line-through">de {brl(Number(p.preco_original))}</span>}
      <span className={`font-display font-bold ${grande ? "text-3xl" : "text-lg"} ${promo ? "text-brand" : ""}`}>
        {promo && <span className="mr-1 text-xs font-medium text-muted-foreground">por</span>}
        {brl(Number(p.preco))}
      </span>
      {promo && textoFimPromocao(p.promocao_fim) && (
        <span className="mt-0.5 inline-flex items-center gap-1 text-xs text-muted-foreground"><Timer className="h-3 w-3" /> Promoção {textoFimPromocao(p.promocao_fim)}</span>
      )}
    </div>
  );
}

export function SelosProduto({ p }: { p: Produto }) {
  const d = descontoPercentual(p);
  return (
    <div className="flex flex-wrap gap-1.5">
      {d > 0 && <Badge className="bg-brand text-brand-foreground hover:bg-brand">-{d}%</Badge>}
      {p.mais_vendido && <Badge variant="secondary" className="gap-1"><Flame className="h-3 w-3" /> Mais vendido</Badge>}
    </div>
  );
}

export function SeloEstoque({ estoque }: { estoque: number }) {
  if (estoque <= 0) return <Badge variant="secondary">Esgotado</Badge>;
  if (estoque <= 5) return <Badge variant="destructive">Últimas {estoque}</Badge>;
  return null;
}
