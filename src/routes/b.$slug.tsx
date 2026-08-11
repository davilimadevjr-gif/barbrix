import { createFileRoute, Link, Outlet, notFound } from "@tanstack/react-router";
import { MapPin, Phone } from "lucide-react";
import { getBarbeariaBySlug } from "@/lib/mock-data";
import { TenantProvider } from "@/lib/tenant";

export const Route = createFileRoute("/b/$slug")({
  loader: ({ params }) => {
    const barbearia = getBarbeariaBySlug(params.slug);
    if (!barbearia) throw notFound();
    return { barbearia };
  },
  component: TenantLayout,
});

function TenantLayout() {
  const { barbearia } = Route.useLoaderData();

  const abas = [
    { to: "/b/$slug", label: "Agendar", exact: true },
    { to: "/b/$slug/loja", label: "Loja", exact: false },
    { to: "/b/$slug/perfil", label: "Meu perfil", exact: false },
  ] as const;

  return (
    <TenantProvider barbearia={barbearia}>
      <div className="min-h-screen bg-background font-sans text-foreground">
        <div className="relative h-40 w-full overflow-hidden md:h-56">
          <img
            src={barbearia.banner}
            alt={`Banner da ${barbearia.nome}`}
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-foreground/25" />
        </div>
        <header className="mx-auto -mt-10 max-w-3xl px-5">
          <div className="rounded-3xl border border-border bg-card p-5 shadow-[var(--shadow-lift)]">
            <div className="flex items-center gap-4">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-brand font-display text-lg font-bold text-brand-foreground">
                {barbearia.logo}
              </span>
              <div className="min-w-0">
                <h1 className="truncate font-display text-xl font-bold tracking-tight">
                  {barbearia.nome}
                </h1>
                <p className="flex items-center gap-1.5 truncate text-sm text-muted-foreground">
                  <MapPin className="h-3.5 w-3.5 shrink-0" /> {barbearia.endereco}
                </p>
                <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  <Phone className="h-3.5 w-3.5" /> {barbearia.whatsapp}
                </p>
              </div>
            </div>
            <nav className="mt-5 flex gap-1 rounded-full bg-muted p-1">
              {abas.map((a) => (
                <Link
                  key={a.label}
                  to={a.to}
                  params={{ slug: barbearia.slug }}
                  activeOptions={{ exact: a.exact }}
                  activeProps={{ className: "bg-card shadow-[var(--shadow-soft)] text-foreground" }}
                  className="flex-1 rounded-full px-3 py-2 text-center text-sm text-muted-foreground"
                >
                  {a.label}
                </Link>
              ))}
            </nav>
          </div>
        </header>
        <main className="mx-auto max-w-3xl px-5 py-8">
          <Outlet />
        </main>
        <footer className="border-t border-border/60 py-8 text-center text-xs text-muted-foreground">
          Agendamento por <span className="font-display font-semibold">Barbrix</span>
        </footer>
      </div>
    </TenantProvider>
  );
}