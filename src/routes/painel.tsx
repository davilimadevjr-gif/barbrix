import { LogoBarbearia } from "@/components/logo-barbearia";
import { createFileRoute, Link, Outlet, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  Clock,
  CreditCard,
  IdCard,
  LayoutDashboard,
  LogOut,
  Package,
  Palette,
  Scissors,
  Users,
  UserSquare2,
  ExternalLink,
  Bot,
  MessagesSquare,
  Wallet,
  BadgePercent,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useMinhaBarbearia, useSessao } from "@/lib/auth";
import { TenantProvider } from "@/lib/tenant";
import { Notificacoes } from "@/components/painel/notificacoes";
import { AvisosAgenda } from "@/components/painel/avisos-agenda";
import { AvisoAssinatura } from "@/components/painel/aviso-assinatura";
import { InstalarApp } from "@/components/instalar-app";
import { registrarServiceWorker } from "@/lib/pwa";
import { useSituacao } from "@/lib/assinatura";
import { useLocation } from "@tanstack/react-router";
import { modulosAtivos } from "@/lib/modulos";

function ExigirPagamento({ barbeariaId }: { barbeariaId: string }) {
  const { data } = useSituacao(barbeariaId);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const semPagamento = !!data && data.acesso === "leitura" && !data.assinatura?.stripe_subscription_id;
  useEffect(() => {
    if (semPagamento && pathname !== "/painel/assinatura") navigate({ to: "/painel/assinatura", replace: true });
  }, [semPagamento, pathname, navigate]);
  return null;
}

export const Route = createFileRoute("/painel")({
  ssr: false,
  component: PainelLayout,
});

const nav = [
  { to: "/painel", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { to: "/painel/agenda", label: "Agenda", icon: CalendarDays },
  { to: "/painel/horarios", label: "Horários", icon: Clock },
  { to: "/painel/equipe", label: "Equipe", icon: Users },
  { to: "/painel/servicos", label: "Serviços", icon: Scissors },
  { modulo: "produtos", to: "/painel/produtos", label: "Produtos", icon: Package },
  { modulo: "atendente", to: "/painel/atendente", label: "Atendente IA", icon: Bot },
  { modulo: "conversas", to: "/painel/conversas", label: "Conversas", icon: MessagesSquare },
  { to: "/painel/clientes", label: "Clientes", icon: UserSquare2 },
  { modulo: "clube", to: "/painel/clube", label: "Cartões e pacotes", icon: IdCard },
  { modulo: "financeiro", to: "/painel/financeiro", label: "Financeiro", icon: Wallet },
  { modulo: "comissoes", to: "/painel/comissoes", label: "Comissões", icon: BadgePercent },
  { to: "/painel/personalizacao", label: "Personalização", icon: Palette },
  { to: "/painel/assinatura", label: "Assinatura", icon: CreditCard },
] as const;

function PainelLayout() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, carregando } = useSessao();
  const { data: barbearia, isPending } = useMinhaBarbearia(user?.id);

  useEffect(() => {
    if (!carregando && !user) {
      navigate({ to: "/auth", search: { modo: undefined }, replace: true });
    }
  }, [carregando, user, navigate]);

  useEffect(() => {
    if (user && !isPending && barbearia === null) {
      navigate({ to: "/onboarding", replace: true });
    }
  }, [user, isPending, barbearia, navigate]);

  useEffect(() => {
    registrarServiceWorker().catch(() => {});
  }, []);

  const sair = async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", search: { modo: undefined }, replace: true });
  };

  if (carregando || !user || isPending || !barbearia) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background font-sans text-sm text-muted-foreground">
        Carregando seu painel…
      </div>
    );
  }

  const ativos: string[] = modulosAtivos(barbearia.segmento, barbearia.modulos);

  return (
    <TenantProvider barbearia={barbearia}>
      <div className="min-h-screen bg-background font-sans text-foreground md:flex">
        <aside className="border-b border-border/60 bg-card md:flex md:min-h-screen md:w-64 md:flex-col md:border-r md:border-b-0">
          <div className="flex items-center gap-3 px-4 py-4 md:px-5 md:py-5">
            <LogoBarbearia logo={barbearia.logo} nome={barbearia.nome} className="h-10 w-10 rounded-xl" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-display font-semibold">{barbearia.nome}</p>
              <p className="truncate text-xs text-muted-foreground">/b/{barbearia.slug}</p>
            </div>
            <Notificacoes />
          </div>
          <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-col md:overflow-visible">
            {nav.filter((n) => !("modulo" in n) || ativos.includes(n.modulo)).map((n) => (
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
          <div className="px-3 pb-3 md:mt-auto md:pb-5">
            <Link
              to="/b/$slug"
              params={{ slug: barbearia.slug }}
              className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm text-muted-foreground hover:bg-muted"
            >
              <ExternalLink className="h-4 w-4" /> Ver página pública
            </Link>
            <button
              type="button"
              onClick={sair}
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm text-muted-foreground hover:bg-muted"
            >
              <LogOut className="h-4 w-4" /> Sair
            </button>
          </div>
        </aside>
        <main className="flex-1 px-4 py-6 pb-24 md:px-9 md:py-7 md:pb-9">
          <ExigirPagamento barbeariaId={barbearia.id} />
          <AvisoAssinatura />
          <AvisosAgenda />
          <Outlet />
        </main>
        <InstalarApp />
      </div>
    </TenantProvider>
  );
}
