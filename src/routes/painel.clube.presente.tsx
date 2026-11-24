import { createFileRoute } from "@tanstack/react-router";
import { CartoesPresente } from "@/components/painel/clube/presente";

export const Route = createFileRoute("/painel/clube/presente")({
  head: () => ({
    meta: [
      { title: "Cartões presente — Barbrix" },
      { name: "description", content: "Venda cartões presente e registre os resgates com controle de saldo." },
      { property: "og:title", content: "Cartões presente — Barbrix" },
      { property: "og:description", content: "Venda cartões presente e registre os resgates com controle de saldo." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CartoesPresente,
});
