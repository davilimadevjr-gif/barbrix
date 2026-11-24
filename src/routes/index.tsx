import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  CalendarCheck,
  Check,
  Gauge,
  Scissors,
  ShoppingBag,
  Sparkles,
  Star,
  Store,
  Trophy,
  Users,
} from "lucide-react";
import { WHATSAPP_COMERCIAL } from "@/lib/assinatura";
import heroImg from "@/assets/hero-operah.jpg";
import { Button } from "@/components/ui/button";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Operah — Agenda + loja de produtos para estabelecimentos" },
      {
        name: "description",
        content:
          "Sistema de agendamento multi-tenant para estabelecimentos: agenda online, vitrine dos profissionais e loja de produtos no mesmo fluxo. A partir de R$50/mês.",
      },
      { property: "og:title", content: "Operah — Agenda + loja para estabelecimentos" },
      {
        property: "og:description",
        content:
          "Agenda online, vitrine dos profissionais e loja de produtos no mesmo fluxo.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

const diferenciais = [
  {
    icon: ShoppingBag,
    titulo: "Loja dentro do agendamento",
    texto:
      "O cliente marca o horário e já leva o produto que o profissional usa. Venda no mesmo fluxo, não numa aba esquecida.",
  },
  {
    icon: Users,
    titulo: "Vitrine do profissional",
    texto:
      "Cada profissional tem mini perfil com foto, especialidade, avaliação e portfólio antes/depois.",
  },
  {
    icon: Gauge,
    titulo: "Status da agenda em tempo real",
    texto:
      "\"Hoje está tranquilo\" ou \"quase lotado\": o cliente sente urgência e agenda na hora.",
  },
  {
    icon: Sparkles,
    titulo: "Combo inteligente",
    texto: "Sugestão automática de serviço + produto com preço especial.",
  },
  {
    icon: Trophy,
    titulo: "Fidelidade visual",
    texto: "\"Faltam 2 atendimentos para 1 grátis\" direto na tela, sem app separado.",
  },
  {
    icon: Store,
    titulo: "Marca própria",
    texto: "Logo, banner e cor de destaque do estabelecimento em uma página só sua.",
  },
];

const planos = [
  {
    nome: "Mensal",
    id: "mensal",
    preco: "R$50",
    destaque: true,
    itens: [
      "Agenda ilimitada",
      "Página pública com sua marca",
      "Até 5 profissionais",
      "Loja de produtos integrada",
      "Suporte por WhatsApp",
    ],
  },
  {
    nome: "Pro",
    id: "pro",
    preco: "R$120",
    destaque: false,
    itens: [
      "Tudo do Mensal",
      "Profissionais ilimitados",
      "Relatórios de faturamento",
      "Comissão automática por produto",
      "Multi-unidades",
    ],
  },
  {
    nome: "Sob medida",
    id: null,
    preco: "Falar",
    destaque: false,
    itens: ["Rede de estabelecimentos", "Domínio próprio", "Onboarding assistido", "SLA dedicado"],
  },
];

const depoimentos = [
  {
    nome: "Rafael M.",
    barbearia: "Studio Bella",
    texto:
      "Em 2 meses a venda de produtos subiu 40%. O cliente compra na hora de marcar o horário.",
  },
  {
    nome: "Caio R.",
    barbearia: "Clínica Pele Viva",
    texto: "Parei de responder WhatsApp o dia todo. A agenda se organiza sozinha.",
  },
  {
    nome: "Duda A.",
    barbearia: "Espaço Lumi",
    texto: "Meus clientes escolhem pelo profissional. O perfil com portfólio fez diferença.",
  },
];

function Landing() {
  return (
    <div className="min-h-screen bg-background font-sans text-foreground">
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <Link to="/" className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <Scissors className="h-4 w-4" />
            </span>
            <span className="font-display text-lg font-bold tracking-tight">Operah</span>
          </Link>
          <nav className="hidden items-center gap-7 text-sm text-muted-foreground md:flex">
            <a href="#diferenciais" className="hover:text-foreground">Diferenciais</a>
            <a href="#planos" className="hover:text-foreground">Planos</a>
            <a href="#faq" className="hover:text-foreground">FAQ</a>
            <Link to="/b/$slug" params={{ slug: "navalha-co" }} className="hover:text-foreground">
              Ver demo
            </Link>
          </nav>
          <div className="flex items-center gap-2">
            <Button asChild variant="ghost" size="sm">
              <Link to="/auth" search={{ modo: undefined }}>Entrar</Link>
            </Button>
            <Button asChild size="sm" className="rounded-full">
              <Link to="/auth" search={{ modo: "criar" }}>Começar agora</Link>
            </Button>
          </div>
        </div>
      </header>

      <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-14 md:grid-cols-2 md:py-24">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full border border-border bg-brand-soft px-3 py-1 text-xs font-medium">
            <Sparkles className="h-3.5 w-3.5" /> Agenda + loja no mesmo fluxo
          </span>
          <h1 className="mt-5 font-display text-4xl leading-[1.05] font-bold tracking-tight md:text-6xl">
            O seu negócio com agenda online e loja própria.
          </h1>
          <p className="mt-5 max-w-lg text-base text-muted-foreground md:text-lg">
            Página exclusiva com a sua marca, vitrine dos profissionais e venda de produtos
            dentro do agendamento. Tudo por R$50 por mês.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg" className="rounded-full">
              <Link to="/auth" search={{ modo: "criar" }}>
                Criar meu negócio <ArrowRight className="ml-1 h-4 w-4" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="rounded-full">
              <Link to="/b/$slug" params={{ slug: "navalha-co" }}>Ver página de exemplo</Link>
            </Button>
          </div>
          <div className="mt-8 flex items-center gap-6 text-sm text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Star className="h-4 w-4 fill-brand text-brand" /> 4.9 de 320 estabelecimentos
            </span>
            <span className="flex items-center gap-1.5">
              <CalendarCheck className="h-4 w-4" /> Sem fidelidade
            </span>
          </div>
        </div>
        <div className="relative">
          <img
            src={heroImg}
            alt="Agenda do Operah aberta em um notebook e em um celular"
            width={1400}
            height={1000}
            className="w-full rounded-3xl object-cover shadow-[var(--shadow-soft)]"
          />
          <div className="absolute -bottom-5 left-5 rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-lift)]">
            <p className="text-xs text-muted-foreground">Hoje</p>
            <p className="font-display text-lg font-bold">12 agendamentos</p>
            <p className="text-xs text-success">+ R$ 380 em produtos</p>
          </div>
        </div>
      </section>

      <section id="diferenciais" className="border-y border-border/60 bg-card/60 py-16 md:py-24">
        <div className="mx-auto max-w-6xl px-5">
          <h2 className="max-w-xl font-display text-3xl font-bold tracking-tight md:text-4xl">
            Não é só marcar horário.
          </h2>
          <p className="mt-3 max-w-xl text-muted-foreground">
            Os sistemas de hoje parecem planilha. O Operah parece a sua marca — e vende
            por você.
          </p>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {diferenciais.map((d) => (
              <div
                key={d.titulo}
                className="rounded-2xl border border-border bg-background p-6 shadow-[var(--shadow-soft)] transition-transform hover:-translate-y-1"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-accent-foreground">
                  <d.icon className="h-5 w-5" />
                </span>
                <h3 className="mt-4 font-display text-lg font-semibold">{d.titulo}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{d.texto}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="planos" className="py-16 md:py-24">
        <div className="mx-auto max-w-6xl px-5">
          <h2 className="font-display text-3xl font-bold tracking-tight md:text-4xl">Planos</h2>
          <p className="mt-3 text-muted-foreground">Cancele quando quiser. Sem taxa de setup.</p>
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {planos.map((p) => (
              <div
                key={p.nome}
                className={`rounded-3xl border p-7 ${
                  p.destaque
                    ? "border-brand bg-card shadow-[var(--shadow-lift)]"
                    : "border-border bg-card/60"
                }`}
              >
                {p.destaque && (
                  <span className="rounded-full bg-brand px-3 py-1 text-xs font-semibold text-brand-foreground">
                    Mais escolhido
                  </span>
                )}
                <h3 className="mt-4 font-display text-xl font-semibold">{p.nome}</h3>
                <p className="mt-2 font-display text-4xl font-bold">
                  {p.preco}
                  {p.preco !== "Falar" && (
                    <span className="text-base font-medium text-muted-foreground">/mês</span>
                  )}
                </p>
                <ul className="mt-6 space-y-2.5 text-sm">
                  {p.itens.map((i) => (
                    <li key={i} className="flex gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" /> {i}
                    </li>
                  ))}
                </ul>
                <Button
                  asChild
                  className="mt-7 w-full rounded-full"
                  variant={p.destaque ? "default" : "outline"}
                >
                  {p.id ? (
                    <Link
                      to="/auth"
                      search={{ modo: "criar" }}
                      onClick={() => localStorage.setItem("barbrix_plano", p.id!)}
                    >
                      Assinar {p.nome}
                    </Link>
                  ) : (
                    <a
                      href={`https://wa.me/${WHATSAPP_COMERCIAL}?text=${encodeURIComponent("Olá! Quero um plano sob medida do Operah.")}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Falar no WhatsApp
                    </a>
                  )}
                </Button>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="border-y border-border/60 bg-card/60 py-16">
        <div className="mx-auto grid max-w-6xl gap-5 px-5 md:grid-cols-3">
          {depoimentos.map((d) => (
            <figure key={d.nome} className="rounded-2xl border border-border bg-background p-6">
              <div className="flex gap-0.5">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star key={i} className="h-4 w-4 fill-brand text-brand" />
                ))}
              </div>
              <blockquote className="mt-3 text-sm">"{d.texto}"</blockquote>
              <figcaption className="mt-4 text-xs text-muted-foreground">
                {d.nome} · {d.barbearia}
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      <section id="faq" className="py-16 md:py-24">
        <div className="mx-auto max-w-3xl px-5">
          <h2 className="font-display text-3xl font-bold tracking-tight">Perguntas frequentes</h2>
          <Accordion type="single" collapsible className="mt-8">
            <AccordionItem value="1">
              <AccordionTrigger>Preciso instalar algum aplicativo?</AccordionTrigger>
              <AccordionContent>
                Não. Seu negócio recebe um link próprio e o cliente agenda pelo navegador do
                celular.
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="2">
              <AccordionTrigger>Posso vender produtos pelo sistema?</AccordionTrigger>
              <AccordionContent>
                Sim. A loja é integrada ao fluxo de agendamento e o cliente pode retirar na
                estabelecimento ou anexar ao próximo horário.
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="3">
              <AccordionTrigger>Cada estabelecimento tem sua própria página?</AccordionTrigger>
              <AccordionContent>
                Sim. Cada assinante tem seu endereço, logo, banner e cor de destaque próprios.
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="4">
              <AccordionTrigger>Como funciona a cobrança?</AccordionTrigger>
              <AccordionContent>
                Assinatura mensal no cartão, cancelável a qualquer momento pelo painel.
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </div>
      </section>

      <footer className="border-t border-border/60 bg-card/60">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-5 py-10 text-sm text-muted-foreground md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-2 text-foreground">
            <Scissors className="h-4 w-4" />
            <span className="font-display font-bold">Operah</span>
          </div>
          <p>contato@operah.com.br · (85) 99999-0000</p>
          <Link to="/admin" className="hover:text-foreground">Área interna</Link>
        </div>
      </footer>
    </div>
  );
}
