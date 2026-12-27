import { createFileRoute } from "@tanstack/react-router";
import { Cabecalho } from "@/components/painel/clube/comum";
import { Fidelidade } from "@/components/painel/clientes/fidelidade";

export const Route = createFileRoute("/painel/clube/fidelidade")({
  head: () => ({
    meta: [
      { title: "Programa de fidelidade — Marrqá" },
      { name: "description", content: "Ative o programa de fidelidade e acompanhe os pontos de cada cliente." },
      { property: "og:title", content: "Programa de fidelidade — Marrqá" },
      { property: "og:description", content: "Ative o programa de fidelidade e acompanhe os pontos de cada cliente." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PaginaFidelidade,
});

function PaginaFidelidade() {
  return (
    <>
      <Cabecalho titulo="Programa de fidelidade" ajuda="Cada atendimento concluído vale 1 ponto para o cliente. Ative o programa para acompanhar o saldo de cada um e avisar pelo WhatsApp." />
      <Fidelidade />
    </>
  );
}
