import { createFileRoute, Link, Outlet, notFound } from "@tanstack/react-router";
import { MapPin, Phone } from "lucide-react";
import { IconesRedes } from "@/components/redes-sociais";
import { LogoBarbearia } from "@/components/logo-barbearia";
import { getBarbeariaPublica } from "@/lib/publico.functions";
import { TenantProvider, useTenant } from "@/lib/tenant";
import { LocalizacaoBarbearia } from "@/components/localizacao-barbearia";

export const Route = createFileRoute("/b/$slug")({
  loader: async ({ params }) => {
    const barbearia = await getBarbeariaPublica({ data: { slug: params.slug } });
    if (!barbearia) throw notFound();
    return { catalogo: barbearia };
  },
  head: ({ loaderData }) => ({ meta: [
    { title: `${loaderData?.catalogo.barbearia.nome ?? "Estabelecimento"} — Agendamento Barbrix` },
    { name: "description", content: "Agende seu atendimento e encontre a localização do estabelecimento." },
    { property: "og:title", content: `${loaderData?.catalogo.barbearia.nome ?? "Estabelecimento"} — Barbrix` },
    { property: "og:description", content: "Serviços, equipe e localização do estabelecimento." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  errorComponent: () => (
    <div className="flex min-h-screen items-center justify-center px-6 text-center font-sans text-sm text-muted-foreground">
      Não conseguimos carregar este estabelecimento agora. Tente novamente em instantes.
    </div>
  ),
  notFoundComponent: () => (
    <div className="flex min-h-screen items-center justify-center px-6 text-center font-sans text-sm text-muted-foreground">
      Estabelecimento não encontrado.
    </div>
  ),
  component: TenantLayout,
});

function TenantLayout() {
  const { catalogo } = Route.useLoaderData();
  const { barbearia, captchaSiteKey: _c, ...publico } = catalogo;
  if (barbearia.disponivel === false) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6 text-center font-sans">
        <div className="max-w-sm">
          <p className="font-display text-2xl font-bold">{barbearia.nome}</p>
          <p className="mt-2 text-muted-foreground">
            O agendamento online está indisponível no momento. Fale diretamente com o estabelecimento.
          </p>
        </div>
      </div>
    );
  }
  return (
    <TenantProvider barbearia={barbearia} publico={publico}>
      <Conteudo slugRota={barbearia.slug} />
    </TenantProvider>
  );
}

function Conteudo({ slugRota }: { slugRota: string }) {
  const { barbearia } = useTenant();
  const { catalogo } = Route.useLoaderData();
  const temVantagens = (catalogo.planos ?? []).length > 0 || !!barbearia.cartao_presente_publico || !!barbearia.fidelidade_ativa;

  const abas = [
    { to: "/b/$slug", label: "Agendar", exact: true },
    { to: "/b/$slug/loja", label: "Loja", exact: false },
    ...(temVantagens ? [{ to: "/b/$slug/planos", label: "Planos", exact: false }] as const : []),
    { to: "/b/$slug/perfil", label: "Meu perfil", exact: false },
  ] as const;

  return (
    <div className="min-h-screen bg-background font-sans text-foreground">
      <div className="relative h-36 w-full overflow-hidden sm:h-48 md:h-64">
        {barbearia.banner ? (
          <img
            src={barbearia.banner}
            alt={`Banner da ${barbearia.nome}`}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="h-full w-full bg-[var(--brand,theme(colors.muted))]" />
        )}
        <div className="absolute inset-0 bg-foreground/25" />
      </div>
      <header className="relative z-10 mx-auto -mt-8 max-w-3xl px-4 sm:px-5">
        <div className="rounded-3xl border border-border bg-card p-5 shadow-[var(--shadow-lift)]">
          <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-4">
            <LogoBarbearia logo={barbearia.logo} nome={barbearia.nome} className="h-14 w-14 rounded-2xl text-lg" />
            <div className="min-w-0">
              <h1 className="font-display text-xl font-bold tracking-tight">{barbearia.nome}</h1>
              <p className="mt-1 flex items-start gap-1.5 text-sm text-muted-foreground">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span className="min-w-0">{barbearia.endereco}</span>
              </p>
              <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Phone className="h-3.5 w-3.5 shrink-0" /> {barbearia.whatsapp}
              </p>
              <IconesRedes redes={barbearia.redes_sociais} className="mt-3" />
            </div>
          </div>
          <nav style={{ gridTemplateColumns: `repeat(${abas.length}, minmax(0, 1fr))` }} className="mt-5 grid gap-1 rounded-full bg-muted p-1">
            {abas.map((a) => (
              <Link
                key={a.label}
                to={a.to}
                params={{ slug: slugRota }}
                activeOptions={{ exact: a.exact }}
                activeProps={{
                  className: "bg-card shadow-[var(--shadow-soft)] text-foreground",
                }}
                className="truncate rounded-full px-2 py-2 text-center text-sm text-muted-foreground sm:px-3"
              >
                {a.label}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-5">
        <Outlet />
        <LocalizacaoBarbearia barbearia={barbearia} />
      </main>
      <footer className="border-t border-border/60 py-8 text-center text-xs text-muted-foreground">
        Agendamento por <span className="font-display font-semibold">Barbrix</span> ·{" "}
        <Link to="/termos" className="underline">Termos</Link> ·{" "}
        <Link to="/privacidade" className="underline">Privacidade</Link>
      </footer>
    </div>
  );
}
