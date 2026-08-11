import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import {
  CalendarDays,
  CreditCard,
  LayoutDashboard,
  Package,
  Palette,
  Scissors,
  Users,
  UserSquare2,
  ExternalLink,
} from "lucide-react";
import { barbearias } from "@/lib/mock-data";
import { TenantProvider } from "@/lib/tenant";

export const Route = createFileRoute("/painel")({
  component: PainelLayout,
});

const nav = [
  { to: "/painel", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { to: "/painel/agenda", label: "Agenda", icon: CalendarDays },
  { to: "/painel/equipe", label: "Equipe", icon: Users },
  { to: "/painel/servicos", label: "Serviços", icon: Scissors },
  { to: "/painel/produtos", label: "Produtos", icon: Package },
  { to: "/painel/clientes", label: "Clientes", icon: UserSquare2 },
  { to: "/painel/personalizacao", label: "Personalização", icon: Palette },
  { to: "/painel/assinatura", label: "Assinatura", icon: CreditCard },
] as const;

function PainelLayout() {
  // Mock de sessão: barbearia logada. Na Fase 2 vem da auth + Supabase.
  const barbearia = barbearias[0]!;

  return (
    <TenantProvider barbearia={barbearia}>
      <div className="min-h-screen bg-background font-sans text-foreground md:flex">
        <aside className="border-b border-border/60 bg-card md:min-h-screen md:w-64 md:border-r md:border-b-0">
          <div className="flex items-center gap-3 px-5 py-5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand font-display font-bold text-brand-foreground">
              {barbearia.logo}
            </span>
            <div className="min-w-0">
              <p className="truncate font-display font-semibold">{barbearia.nome}</p>
              <p className="truncate text-xs text-muted-foreground">/b/{barbearia.slug}</p>
            </div>
          </div>
          <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-col md:overflow-visible">
            {nav.map((n) => (
              <Link
                key={n.to}
                to={n.to}
                activeOptions={{ exact: "exact" in n ? n.exact : false }}
                activeProps={{ className: "bg-brand-soft text-foreground font-medium" }}
                className="flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-muted-foreground transition-colors hover:bg-muted"
              >
                <n.icon className="h-4 w-4" />
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="hidden px-3 md:block">
            <Link
              to="/b/$slug"
              params={{ slug: barbearia.slug }}
              className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm text-muted-foreground hover:bg-muted"
            >
              <ExternalLink className="h-4 w-4" /> Ver página pública
            </Link>
          </div>
        </aside>
        <main className="flex-1 px-5 py-7 md:px-9">
          <Outlet />
        </main>
      </div>
    </TenantProvider>
  );
}