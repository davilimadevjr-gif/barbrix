import type { ReactNode } from "react";

/** Bloco padrão da página pública: título e conteúdo, separados por uma linha. */
export function Secao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section aria-label={titulo} className="mt-8 border-t border-border pt-6">
      <h2 className="font-display text-lg font-semibold">{titulo}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}
