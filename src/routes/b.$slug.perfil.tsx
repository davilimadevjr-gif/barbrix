import { createFileRoute } from "@tanstack/react-router";
import { Gift } from "lucide-react";
import { useTenant } from "@/lib/tenant";

export const Route = createFileRoute("/b/$slug/perfil")({
  head: ({ params }) => ({
    meta: [
      { title: `Meu perfil — ${params.slug}` },
      {
        name: "description",
        content: "Histórico de atendimentos, produtos comprados e progresso do seu cartão fidelidade.",
      },
      { property: "og:title", content: "Meu perfil no estabelecimento" },
      { property: "og:description", content: "Histórico de atendimentos, compras e fidelidade." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Perfil,
});

function Perfil() {
  const { barbearia } = useTenant();
  return <div className="py-8 text-center">
    {barbearia.fidelidade_ativa ? <><Gift className="mx-auto h-10 w-10 text-brand" /><h2 className="mt-4 font-display text-xl font-semibold">Fidelidade da {barbearia.nome}</h2><p className="mt-2 text-sm text-muted-foreground">Cada atendimento concluído vale 1 ponto.</p><p className="mt-2 text-sm text-muted-foreground">Consulte seus pontos com a equipe do estabelecimento.</p></> : <><h2 className="font-display text-xl font-semibold">Meu perfil</h2><p className="mt-2 text-sm text-muted-foreground">Fale com a equipe para consultar seu histórico de atendimentos.</p></>}
  </div>;
}