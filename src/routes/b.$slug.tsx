import { useEffect, useState } from "react";
import { createFileRoute, Link, Outlet, notFound, useMatchRoute } from "@tanstack/react-router";
import { CalendarDays, MapPin, Phone, ShoppingBag, Sparkles, UserRound } from "lucide-react";
import { IconesRedes } from "@/components/redes-sociais";
import { LogoBarbearia } from "@/components/logo-barbearia";
import { getBarbeariaPublica } from "@/lib/publico.functions";
import { TenantProvider, useTenant } from "@/lib/tenant";
import { useCarrinhoLoja } from "@/lib/carrinho-loja";
import { formatarTelefone } from "@/lib/telefone";
import { LocalizacaoBarbearia } from "@/components/localizacao-barbearia";
import { SobreEstabelecimento } from "@/components/publico/sobre-estabelecimento";
import { AvaliacoesPublicas } from "@/components/publico/vitrine";
import { situacaoAgora } from "@/lib/horario-funcionamento";

export const Route = createFileRoute("/b/$slug")({
  loader: async ({ params }) => {
    const barbearia = await getBarbeariaPublica({ data: { slug: params.slug } });
    if (!barbearia) throw notFound();
    return { catalogo: barbearia };
  },
  head: ({ loaderData }) => ({ meta: [
    { title: `${loaderData?.catalogo.barbearia.nome ?? "Estabelecimento"} — Agendamento Marrqá` },
    { name: "description", content: "Agende seu atendimento e encontre a localização do estabelecimento." },
    { property: "og:title", content: `${loaderData?.catalogo.barbearia.nome ?? "Estabelecimento"} — Marrqá` },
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
  const { barbearia, horarios } = useTenant();
  const { catalogo } = Route.useLoaderData();
  // Calculado só no navegador: a hora do servidor renderizaria um texto diferente.
  const [situacao, setSituacao] = useState<ReturnType<typeof situacaoAgora>>(null);
  useEffect(() => setSituacao(situacaoAgora(horarios, barbearia.fuso ?? "America/Fortaleza")), [horarios, barbearia.fuso]);
  const temVantagens = (catalogo.planos ?? []).length > 0 || !!barbearia.cartao_presente_publico || !!barbearia.fidelidade_ativa;

  const matchRoute = useMatchRoute();
  const emProduto = !!matchRoute({ to: "/b/$slug/produto/$produtoId", params: { slug: slugRota }, fuzzy: true });
  const mostrarMapa = !!matchRoute({ to: "/b/$slug", params: { slug: slugRota } }) || !!matchRoute({ to: "/b/$slug/perfil", params: { slug: slugRota } });
  const naLoja = !!matchRoute({ to: "/b/$slug/loja", params: { slug: slugRota } });
  const { carrinho } = useCarrinhoLoja(slugRota);
  const qtdCarrinho = Object.values(carrinho).reduce((n, q) => n + q, 0);
  const abas = [
    { to: "/b/$slug", label: "Agendar", curto: "Agendar", icone: CalendarDays, exact: true },
    { to: "/b/$slug/loja", label: "Loja", curto: "Loja", icone: ShoppingBag, exact: false },
    ...(temVantagens ? [{ to: "/b/$slug/planos", label: "Planos", curto: "Planos", icone: Sparkles, exact: false }] as const : []),
    { to: "/b/$slug/perfil", label: "Meu perfil", curto: "Perfil", icone: UserRound, exact: false },
  ] as const;

  return (
    <div className="min-h-screen bg-canvas font-sans text-foreground">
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
        <div className="absolute inset-0 bg-gradient-to-t from-foreground/40 to-transparent" />
      </div>
      <header className="relative z-10 mx-auto -mt-8 max-w-3xl px-4 sm:px-5">
        <div className="rounded-3xl border border-border bg-card p-5 shadow-[var(--shadow-lift)]">
          <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-4">
            <LogoBarbearia logo={barbearia.logo} nome={barbearia.nome} className="h-14 w-14 rounded-2xl text-lg" />
            <div className="min-w-0">
              <h1 className="font-display text-xl font-bold tracking-tight">{barbearia.nome}</h1>
              {situacao && <p className={`mt-0.5 text-xs font-medium ${situacao.aberto ? "text-emerald-700" : "text-muted-foreground"}`}>{situacao.texto}</p>}
              {barbearia.endereco && <p className="mt-1 flex items-start gap-1.5 text-sm text-muted-foreground">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span className="min-w-0">{barbearia.endereco}</span>
              </p>}
              {barbearia.whatsapp && <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
                <Phone className="h-3.5 w-3.5 shrink-0" /> {formatarTelefone(barbearia.whatsapp)}
              </p>}
              <IconesRedes redes={barbearia.redes_sociais} className="mt-3" />
            </div>
          </div>
          <nav aria-label="Seções" style={{ gridTemplateColumns: `repeat(${abas.length}, minmax(0, 1fr))` }} className="mt-5 hidden gap-1 rounded-full bg-muted p-1 sm:grid">
            {abas.map((a) => {
              const forcado = a.to === "/b/$slug/loja" && emProduto;
              return (
              <Link
                key={a.label}
                to={a.to}
                params={{ slug: slugRota }}
                activeOptions={{ exact: a.exact }}
                activeProps={{ className: "!bg-brand !text-brand-foreground", "aria-current": "page" }}
                className={`flex min-w-0 items-center justify-center gap-1.5 rounded-full px-3 py-2 text-sm transition-colors ${forcado ? "!bg-brand !text-brand-foreground" : "text-muted-foreground"}`}
              >
                <span className="relative">
                  <a.icone className="h-5 w-5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true" />
                  {a.to === "/b/$slug/loja" && qtdCarrinho > 0 && (
                    <span className="absolute -right-2.5 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">{qtdCarrinho}</span>
                  )}
                </span>
                <span className="sm:hidden">{a.curto}</span>
                <span className="hidden sm:inline">{a.label}</span>
              </Link>
            );})}
          </nav>
        </div>
      </header>
      <main className={`mx-auto ${naLoja ? "max-w-3xl lg:max-w-6xl" : "max-w-3xl"} px-4 py-8 sm:px-5`}>
        <Outlet />
        {!!matchRoute({ to: "/b/$slug", params: { slug: slugRota } }) && <SobreEstabelecimento />}
        {!!matchRoute({ to: "/b/$slug", params: { slug: slugRota } }) && <AvaliacoesPublicas />}
        {mostrarMapa && <LocalizacaoBarbearia barbearia={barbearia} />}
      </main>
      <footer className="border-t border-border/60 pt-8 pb-24 sm:pb-8 text-center text-xs text-muted-foreground">
        Agendamento por <span className="font-display font-semibold">Marrqá</span> ·{" "}
        <Link to="/termos" className="underline">Termos</Link> ·{" "}
        <Link to="/privacidade" className="underline">Privacidade</Link>
      </footer>
      <nav aria-label="Seções" style={{ gridTemplateColumns: `repeat(${abas.length}, minmax(0, 1fr))` }} className="fixed inset-x-0 bottom-0 z-40 grid gap-1 border-t border-border bg-background/95 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur sm:hidden">
        {abas.map((a) => {
              const forcado = a.to === "/b/$slug/loja" && emProduto;
              return (
              <Link
                key={a.label}
                to={a.to}
                params={{ slug: slugRota }}
                activeOptions={{ exact: a.exact }}
                activeProps={{ className: "!bg-brand !text-brand-foreground", "aria-current": "page" }}
                className={`flex min-h-12 min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-center text-[11px] font-medium leading-tight transition-colors ${forcado ? "!bg-brand !text-brand-foreground" : "text-muted-foreground"}`}
              >
                <span className="relative">
                  <a.icone className="h-5 w-5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true" />
                  {a.to === "/b/$slug/loja" && qtdCarrinho > 0 && (
                    <span className="absolute -right-2.5 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">{qtdCarrinho}</span>
                  )}
                </span>
                <span className="sm:hidden">{a.curto}</span>
                <span className="hidden sm:inline">{a.label}</span>
              </Link>
            );})}
      </nav>
    </div>
  );
}
