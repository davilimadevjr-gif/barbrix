import { Link } from "@tanstack/react-router";
import { Scissors } from "lucide-react";
import type { ReactNode } from "react";

export function PaginaLegal({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-background px-5 py-10 font-sans text-foreground">
      <article className="mx-auto max-w-3xl">
        <Link to="/" className="mb-8 flex items-center gap-2 font-display font-bold">
          <Scissors className="h-4 w-4" /> Barbrix
        </Link>
        <p className="mb-6 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm font-medium">
          Texto-base — revisar com advogado antes da publicação definitiva.
        </p>
        <h1 className="font-display text-3xl font-bold tracking-tight">{titulo}</h1>
        <p className="mt-1 text-sm text-muted-foreground">Versão de novembro de 2026</p>
        <div className="mt-8 space-y-6 text-sm leading-relaxed [&_h2]:mt-8 [&_h2]:font-display [&_h2]:text-lg [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc">
          {children}
        </div>
        <p className="mt-10 text-sm text-muted-foreground">
          <Link to="/termos" className="underline">Termos de Uso</Link> ·{" "}
          <Link to="/privacidade" className="underline">Política de Privacidade</Link>
        </p>
      </article>
    </div>
  );
}
