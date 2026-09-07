import { createFileRoute, Link, Outlet, notFound } from "@tanstack/react-router";
import { MapPin, Phone } from "lucide-react";
import type { Barbearia } from "@/lib/tipos";
import { getBarbeariaPublica } from "@/lib/publico.functions";
import { TenantProvider, useTenant } from "@/lib/tenant";

export const Route = createFileRoute("/b/$slug")({
  loader: async ({ params }) => {
    const barbearia = await getBarbeariaPublica({ data: { slug: params.slug } });
    if (!barbearia) throw notFound();
    return { barbearia: barbearia as Barbearia };
  },
  errorComponent: () => (
    <div className="flex min-h-screen items-center justify-center px-6 text-center font-sans text-sm text-muted-foreground">
      Não conseguimos carregar esta barbearia agora. Tente novamente em instantes.
    </div>
  ),
  notFoundComponent: () => (
    <div className="flex min-h-screen items-center justify-center px-6 text-center font-sans text-sm text-muted-foreground">
      Barbearia não encontrada.
    </div>
  ),
  component: TenantLayout,
});

function TenantLayout() {
  const { barbearia } = Route.useLoaderData();
  return (
    <TenantProvider barbearia={barbearia}>
      <Conteudo slugRota={barbearia.slug} />
    </TenantProvider>
  );
}

function Conteudo({ slugRota }: { slugRota: string }) {
  const { barbearia } = useTenant();

  const abas = [
    { to: "/b/$slug", label: "Agendar", exact: true },
    { to: "/b/$slug/loja", label: "Loja", exact: false },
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
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-brand font-display text-lg font-bold text-brand-foreground">
              {barbearia.logo}
            </span>
            <div className="min-w-0">
              <h1 className="font-display text-xl font-bold tracking-tight">{barbearia.nome}</h1>
              <p className="mt-1 flex items-start gap-1.5 text-sm text-muted-foreground">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span className="min-w-0">{barbearia.endereco}</span>
              </p>
              <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Phone className="h-3.5 w-3.5 shrink-0" /> {barbearia.whatsapp}
              </p>
            </div>
          </div>
          <nav className="mt-5 grid grid-cols-3 gap-1 rounded-full bg-muted p-1">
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
      </main>
      <footer className="border-t border-border/60 py-8 text-center text-xs text-muted-foreground">
        Agendamento por <span className="font-display font-semibold">Barbrix</span>
      </footer>
    </div>
  );
}
