import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRight, Gift, IdCard, Layers, Star } from "lucide-react";
import { PageHeader } from "@/components/painel/page-header";

export const Route = createFileRoute("/painel/clube/")({
  head: () => ({
    meta: [
      { title: "Cartões presente, pacotes e assinaturas — Marrqá" },
      { name: "description", content: "Fidelidade, cartões presente, assinaturas e pacotes de serviços do estabelecimento." },
      { property: "og:title", content: "Cartões presente, pacotes e assinaturas — Marrqá" },
      { property: "og:description", content: "Fidelidade, cartões presente, assinaturas e pacotes de serviços do estabelecimento." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Hub,
});

const CARTOES = [
  { to: "/painel/clube/fidelidade", titulo: "Programa de fidelidade", texto: "Pontos por atendimento concluído; acompanhe o saldo de cada cliente.", icone: Star },
  { to: "/painel/clube/presente", titulo: "Cartões presente", texto: "Venda cartões presente para os clientes presentearem família e amigos.", icone: Gift },
  { to: "/painel/clube/assinaturas", titulo: "Assinaturas", texto: "Clientes usam os serviços incluídos quantas vezes quiserem durante o período definido.", icone: IdCard },
  { to: "/painel/clube/pacotes", titulo: "Pacotes", texto: "Combine um ou mais serviços com quantidade de sessões e incentive visitas regulares.", icone: Layers },
] as const;

function Hub() {
  return (
    <>
      <PageHeader titulo="Cartões presente, pacotes e assinaturas" sub="Receita recorrente e clientes voltando mais vezes." />
      <div className="grid gap-5 md:grid-cols-2">
        {CARTOES.map(({ to, titulo, texto, icone: I }) => (
          <Link key={to} to={to} className="group flex items-start gap-4 rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)] transition hover:border-foreground/30">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand"><I className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1">
              <span className="block font-display text-lg font-semibold">{titulo}</span>
              <span className="mt-1 block text-sm text-muted-foreground">{texto}</span>
            </span>
            <ChevronRight className="mt-1 h-5 w-5 text-muted-foreground transition group-hover:translate-x-0.5" />
          </Link>
        ))}
      </div>
    </>
  );
}
