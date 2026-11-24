import { createFileRoute } from "@tanstack/react-router";
import { PlanosClube } from "@/components/painel/clube/planos";

export const Route = createFileRoute("/painel/clube/pacotes")({
  head: () => ({
    meta: [
      { title: "Pacotes — Barbrix" },
      { name: "description", content: "Crie pacotes de serviços com sessões e acompanhe o uso de cada cliente." },
      { property: "og:title", content: "Pacotes — Barbrix" },
      { property: "og:description", content: "Crie pacotes de serviços com sessões e acompanhe o uso de cada cliente." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <PlanosClube tipo="pacote" />,
});
