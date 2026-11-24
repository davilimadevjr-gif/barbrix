import { createFileRoute, getRouteApi } from "@tanstack/react-router";
import { useTenant } from "@/lib/tenant";
import { CartaoPlano, CartaoPresentePublico, SeloFidelidade } from "@/components/vitrine-planos";

const rotaBarbearia = getRouteApi("/b/$slug");

export const Route = createFileRoute("/b/$slug/planos")({
  head: ({ params }) => ({
    meta: [
      { title: `Planos e vantagens — ${params.slug}` },
      { name: "description", content: "Assinaturas, pacotes, cartão presente e fidelidade do estabelecimento." },
      { property: "og:title", content: "Planos e vantagens do estabelecimento" },
      { property: "og:description", content: "Economize com assinaturas e pacotes, presenteie com cartão presente e acumule pontos." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Planos,
});

function Planos() {
  const { barbearia } = useTenant();
  const { catalogo } = rotaBarbearia.useLoaderData();
  const planos = catalogo.planos ?? [];
  const assinaturas = planos.filter((p) => p.tipo === "assinatura");
  const pacotes = planos.filter((p) => p.tipo === "pacote");
  const vazio = planos.length === 0 && !barbearia.cartao_presente_publico && !barbearia.fidelidade_ativa;
  return (
    <div className="space-y-8">
      {vazio && <p className="py-10 text-center text-sm text-muted-foreground">Este estabelecimento ainda não tem planos disponíveis.</p>}
      {barbearia.fidelidade_ativa && <SeloFidelidade />}
      {assinaturas.length > 0 && (
        <section>
          <h2 className="font-display text-lg font-semibold">Assinaturas</h2>
          <p className="mb-3 text-sm text-muted-foreground">Pague um valor fixo e venha quando quiser.</p>
          <div className="grid gap-3 sm:grid-cols-2">{assinaturas.map((p) => <CartaoPlano key={p.id} plano={p} barbearia={barbearia} />)}</div>
        </section>
      )}
      {pacotes.length > 0 && (
        <section>
          <h2 className="font-display text-lg font-semibold">Pacotes</h2>
          <p className="mb-3 text-sm text-muted-foreground">Compre alguns atendimentos de uma vez e economize.</p>
          <div className="grid gap-3 sm:grid-cols-2">{pacotes.map((p) => <CartaoPlano key={p.id} plano={p} barbearia={barbearia} />)}</div>
        </section>
      )}
      {barbearia.cartao_presente_publico && <CartaoPresentePublico barbearia={barbearia} />}
    </div>
  );
}
