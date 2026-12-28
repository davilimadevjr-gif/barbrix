import { useQuery } from "@tanstack/react-query";
import { Star, Tag } from "lucide-react";
import { Secao } from "./secao";
import { vitrinePublica } from "@/lib/divulgacao.functions";
import { descreverPromocao } from "@/lib/promocoes";
import { useTenant } from "@/lib/tenant";

function useVitrine() {
  const { barbearia } = useTenant();
  return useQuery({ queryKey: ["vitrine", barbearia.slug], queryFn: () => vitrinePublica({ data: { slug: barbearia.slug } }), staleTime: 60_000 }).data;
}

export function PromocoesPublicas() {
  const v = useVitrine();
  if (!v?.promocoes.length) return null;
  return (
    <ul className="mb-6 space-y-2" aria-label="Promoções">
      {v.promocoes.map((p) => (
        <li key={p.id} className="flex items-start gap-2.5 rounded-2xl border border-border bg-brand-soft p-3">
          <Tag className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
          <span className="text-sm"><strong>{p.nome}</strong> <span className="text-muted-foreground">{descreverPromocao(p)}</span></span>
        </li>
      ))}
    </ul>
  );
}

export function Estrelas({ nota }: { nota: number }) {
  return (
    <span className="inline-flex gap-0.5" role="img" aria-label={`${nota} de 5 estrelas`}>
      {[1, 2, 3, 4, 5].map((n) => <Star key={n} className={`h-3.5 w-3.5 ${n <= Math.round(nota) ? "fill-brand text-brand" : "text-muted-foreground/40"}`} />)}
    </span>
  );
}

export function AvaliacoesPublicas() {
  const v = useVitrine();
  if (!v?.total) return null;
  return (
    <Secao titulo="Avaliações">
      <p className="flex items-center gap-2 text-sm">
        <span className="font-display text-2xl font-bold">{Number(v.media).toFixed(1).replace(".", ",")}</span>
        <Estrelas nota={Number(v.media)} />
        <span className="text-muted-foreground">{v.total} {v.total === 1 ? "avaliação" : "avaliações"} de clientes atendidos</span>
      </p>
      <ul className="mt-3 space-y-3">
        {v.avaliacoes.map((a) => (
          <li key={a.id} className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-medium">{a.nome}</p>
              <Estrelas nota={a.nota} />
            </div>
            {a.comentario && <p className="mt-1.5 text-sm text-muted-foreground">{a.comentario}</p>}
            {a.resposta && <p className="mt-2 rounded-xl bg-muted p-2.5 text-sm"><strong>Resposta:</strong> {a.resposta}</p>}
          </li>
        ))}
      </ul>
    </Secao>
  );
}
