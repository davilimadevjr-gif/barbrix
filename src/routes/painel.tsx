import { LogoBarbearia } from "@/components/logo-barbearia";
import { createFileRoute, Link, Outlet, useNavigate } from "@tanstack/react-router";
import { Fragment, useEffect, useState } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  Clock,
  CreditCard,
  IdCard,
  LayoutDashboard,
  LogOut,
  ShieldCheck,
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
  Megaphone,
  Banknote,
  Plug,
  Menu,
  Grid2x2,
  Download,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useEhAdm, useMinhaBarbearia, useSessao } from "@/lib/auth";
import { visitandoComoAdm, voltarAoAdm } from "@/lib/adm";
import { TenantProvider } from "@/lib/tenant";
import { Notificacoes } from "@/components/painel/notificacoes";
import { AvisosAgenda } from "@/components/painel/avisos-agenda";
import { AvisoAssinatura } from "@/components/painel/aviso-assinatura";
import { InstalarApp } from "@/components/instalar-app";
import { registrarServiceWorker } from "@/lib/pwa";
import { useSituacao } from "@/lib/assinatura";
import { useLocation } from "@tanstack/react-router";
import { modulosAtivos } from "@/lib/modulos";
import { chamarEquipe, lerConvite, type AcessoEquipe } from "@/lib/equipe";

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
  { grupo: "Dia a dia", to: "/painel", label: "Início", icon: LayoutDashboard, exact: true },
  { grupo: "Dia a dia", to: "/painel/agenda", label: "Agenda", icon: CalendarDays },
  { grupo: "Dia a dia", to: "/painel/clientes", label: "Clientes", icon: UserSquare2 },
  { grupo: "Dia a dia", modulo: "conversas", to: "/painel/conversas", label: "Conversas", icon: MessagesSquare },
  { grupo: "Dia a dia", modulo: "atendente", to: "/painel/atendente", label: "Atendente IA", icon: Bot },
  { grupo: "Negócio", to: "/painel/servicos", label: "Serviços", icon: Scissors },
  { grupo: "Negócio", to: "/painel/equipe", label: "Equipe", icon: Users },
  { grupo: "Negócio", to: "/painel/horarios", label: "Horários", icon: Clock },
  { grupo: "Negócio", to: "/painel/marketing", label: "Marketing", icon: Megaphone },
  { grupo: "Negócio", modulo: "produtos", to: "/painel/produtos", label: "Produtos", icon: Package },
  { grupo: "Negócio", modulo: "clube", to: "/painel/clube", label: "Cartões e pacotes", icon: IdCard },
  { grupo: "Dinheiro", to: "/painel/caixa", label: "Caixa", icon: Banknote },
  { grupo: "Dinheiro", modulo: "financeiro", to: "/painel/financeiro", label: "Financeiro", icon: Wallet },
  { grupo: "Dinheiro", modulo: "comissoes", to: "/painel/comissoes", label: "Comissões", icon: BadgePercent },
  { grupo: "Conta", to: "/painel/integracoes", label: "Integrações", icon: Plug },
  { grupo: "Conta", to: "/painel/personalizacao", label: "Personalização", icon: Palette },
  { grupo: "Conta", to: "/painel/assinatura", label: "Assinatura", icon: CreditCard },
] as const;

function PainelLayout() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [maisAberto, setMaisAberto] = useState(false);
  useEffect(() => setMaisAberto(false), [pathname]);
  const queryClient = useQueryClient();
  const { user, carregando } = useSessao();
  const { data: barbearia, isPending } = useMinhaBarbearia(user?.id);
  const { data: ehAdm } = useEhAdm(user?.id);

  useEffect(() => {
    if (!carregando && !user) {
      navigate({ to: "/auth", search: { modo: undefined }, replace: true });
    }
  }, [carregando, user, navigate]);

  useEffect(() => {
    if (user && lerConvite()) {
      navigate({ to: "/equipe", replace: true });
      return;
    }
    if (user && !isPending && ehAdm !== undefined && barbearia === null) {
      // o adm da plataforma e o profissional convidado podem não ter estabelecimento próprio
      if (ehAdm) navigate({ to: "/admin", replace: true });
      else
        chamarEquipe<AcessoEquipe[]>("equipe_meus_acessos")
          .catch(() => [])
          .then((a) => navigate({ to: a.length ? "/equipe" : "/onboarding", replace: true }));
    }
  }, [user, isPending, ehAdm, barbearia, navigate]);

  useEffect(() => {
    registrarServiceWorker().catch(() => {});
  }, []);

  const sair = async () => {
    if (visitandoComoAdm()) return voltarAoAdm(); // não derruba as sessões do dono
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
  const itens = nav.filter((n) => !("modulo" in n) || ativos.includes(n.modulo));
  const principaisTo = ["/painel", "/painel/agenda", "/painel/clientes", ativos.includes("financeiro") ? "/painel/financeiro" : "/painel/horarios"];
  const principais = principaisTo.map((t) => itens.find((i) => i.to === t)).filter((i): i is (typeof itens)[number] => !!i);
  const extras = itens.filter((i) => !principaisTo.includes(i.to));
  const extraAtivo = extras.some((i) => pathname === i.to || pathname.startsWith(i.to + "/"));

  return (
    <TenantProvider barbearia={barbearia}>
      {visitandoComoAdm() && (
        <div role="status" className="flex flex-wrap items-center justify-center gap-3 bg-foreground px-4 py-2 text-sm text-background">
          Você está no painel de {barbearia.nome} como adm.
          <button type="button" onClick={() => void voltarAoAdm()} className="font-medium underline">Voltar ao painel adm</button>
        </div>
      )}
      <div className="min-h-screen bg-canvas font-sans text-foreground md:flex">
        <aside className="sticky top-0 z-40 border-b border-border/60 bg-card/95 backdrop-blur md:flex md:h-screen md:w-64 md:shrink-0 md:flex-col md:border-r md:border-b-0">
          <div className="flex items-center gap-3 px-4 py-3 md:px-5 md:py-5">
            <LogoBarbearia logo={barbearia.logo} nome={barbearia.nome} className="h-10 w-10 rounded-xl" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-display font-semibold">{barbearia.nome}</p>
              <p className="truncate text-xs text-muted-foreground">/b/{barbearia.slug}</p>
            </div>
            <Notificacoes />
            <button type="button" aria-label="Abrir menu" onClick={() => setMaisAberto(true)} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-muted-foreground hover:bg-muted md:hidden">
              <Menu className="h-5 w-5" />
            </button>
          </div>
          <nav className="hidden min-h-0 flex-1 gap-0.5 overflow-y-auto px-3 pb-3 md:flex md:flex-col">
            {itens.map((n, i) => (
              <Fragment key={n.to}>
                {n.grupo !== itens[i - 1]?.grupo && (
                  <p className="px-3 pb-1 pt-3 text-xs font-medium text-muted-foreground first:pt-0">{n.grupo}</p>
                )}
                <Link
                  to={n.to}
                  activeOptions={{ exact: "exact" in n ? n.exact : false }}
                  activeProps={{ className: "bg-foreground text-background font-medium", "aria-current": "page" }}
                  inactiveProps={{ className: "text-foreground/75 hover:bg-muted" }}
                  className="flex shrink-0 items-center gap-3 rounded-lg px-3 py-1.5 text-sm transition-colors"
                >
                  <n.icon className="h-[18px] w-[18px]" />
                  {n.label}
                </Link>
              </Fragment>
            ))}
          </nav>
          <div className="hidden border-t border-border/60 px-3 py-3 md:block">
            <Link
              to="/b/$slug"
              params={{ slug: barbearia.slug }}
              className="flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted"
            >
              <ExternalLink className="h-4 w-4" /> Ver página pública
            </Link>
            {ehAdm && <Link to="/admin" className="flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted"><ShieldCheck className="h-4 w-4" /> Painel adm</Link>}
            <Link to="/instalar" className="flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted">
              <Download className="h-4 w-4" /> Baixar o app
            </Link>
            <button
              type="button"
              onClick={sair}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-sm text-muted-foreground hover:bg-muted"
            >
              <LogOut className="h-4 w-4" /> Sair
            </button>
          </div>
        </aside>
        <main className="min-w-0 flex-1 px-4 py-5 pb-28 md:px-8 md:py-7 md:pb-10">
          <div className="mx-auto max-w-7xl">
          <ExigirPagamento barbeariaId={barbearia.id} />
          <AvisoAssinatura />
          <AvisosAgenda />
          <Outlet />
          </div>
        </main>
        <nav aria-label="Menu principal" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-border/60 bg-card/95 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
          {principais.map((n) => (
            <Link
              key={n.to}
              to={n.to}
              activeOptions={{ exact: "exact" in n ? n.exact : false }}
              activeProps={{ className: "font-semibold text-foreground [&_span.icone]:bg-brand [&_span.icone]:text-brand-foreground" }}
              className="flex min-w-0 flex-col items-center gap-0.5 py-2 text-[11px] text-muted-foreground"
            >
              <span className="icone grid h-7 w-12 place-items-center rounded-full transition-colors"><n.icon className="h-5 w-5" /></span>
              <span className="w-full truncate text-center">{n.label}</span>
            </Link>
          ))}
          <button type="button" onClick={() => setMaisAberto(true)} className={`flex min-w-0 flex-col items-center gap-0.5 py-2 text-[11px] ${extraAtivo ? "font-semibold text-foreground" : "text-muted-foreground"}`}>
            <span className={`grid h-7 w-12 place-items-center rounded-full ${extraAtivo ? "bg-brand text-brand-foreground" : ""}`}><Grid2x2 className="h-5 w-5" /></span>
            <span>Mais</span>
          </button>
        </nav>
        <Sheet open={maisAberto} onOpenChange={setMaisAberto}>
          <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto rounded-t-3xl pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            <SheetHeader><SheetTitle>Menu</SheetTitle></SheetHeader>
            <div className="mt-4 grid grid-cols-3 gap-2">
              {extras.map((n) => (
                <Link key={n.to} to={n.to} activeProps={{ className: "bg-foreground text-background hover:bg-foreground" }} className="flex flex-col items-center gap-2 min-h-20 justify-center rounded-2xl bg-muted px-2 py-3 text-center text-xs font-medium hover:bg-accent">
                  <n.icon className="h-5 w-5" />
                  <span className="leading-tight">{n.label}</span>
                </Link>
              ))}
            </div>
            <div className="mt-4 space-y-1 border-t border-border/60 pt-3">
              <Link to="/b/$slug" params={{ slug: barbearia.slug }} className="flex items-center gap-2 rounded-xl px-3 py-3 text-sm text-muted-foreground hover:bg-muted">
                <ExternalLink className="h-4 w-4" /> Ver página pública
              </Link>
              {ehAdm && <Link to="/admin" className="flex items-center gap-2 rounded-xl px-3 py-3 text-sm text-muted-foreground hover:bg-muted"><ShieldCheck className="h-4 w-4" /> Painel adm</Link>}
              <Link to="/instalar" className="flex items-center gap-2 rounded-xl px-3 py-3 text-sm text-muted-foreground hover:bg-muted">
                <Download className="h-4 w-4" /> Baixar o app
              </Link>
              <button type="button" onClick={sair} className="flex w-full items-center gap-2 rounded-xl px-3 py-3 text-left text-sm text-muted-foreground hover:bg-muted">
                <LogOut className="h-4 w-4" /> Sair
              </button>
            </div>
          </SheetContent>
        </Sheet>
        <InstalarApp />
      </div>
    </TenantProvider>
  );
}
