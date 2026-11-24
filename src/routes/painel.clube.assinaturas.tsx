import { createFileRoute } from "@tanstack/react-router";
import { PlanosClube } from "@/components/painel/clube/planos";

export const Route = createFileRoute("/painel/clube/assinaturas")({
  head: () => ({
    meta: [
      { title: "Assinaturas — Barbrix" },
      { name: "description", content: "Crie planos de assinatura e acompanhe as assinaturas vendidas." },
      { property: "og:title", content: "Assinaturas — Barbrix" },
      { property: "og:description", content: "Crie planos de assinatura e acompanhe as assinaturas vendidas." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <PlanosClube tipo="assinatura" />,
});
