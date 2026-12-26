import { useEffect, useRef, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  CalendarCheck,
  CalendarDays,
  Check,
  Gift,
  Lock,
  PiggyBank,
  ReceiptText,
  ShoppingBag,
  Users,
  Wallet,
} from "lucide-react";
import { LogoMarca } from "@/components/marca";
import { PlanosPeriodos } from "@/components/planos-periodos";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { WHATSAPP_COMERCIAL } from "@/lib/assinatura";
import { BONUS_ANUAL, PERIODOS, economia, porMes } from "@/lib/periodos";
import { PAGINAS, provasDe, type PaginaNicho } from "@/lib/vendas";

const EMAIL = "davilimadevjr@gmail.com";
/** Troque ao regravar as demonstrações, para o navegador não usar o arquivo antigo. */
const VER = "?v=3";

/** Metadados de cada página (título, descrição e compartilhamento). */
export const headVendas = (c: PaginaNicho) => () => ({
  meta: [
    { title: c.titulo },
    { name: "description", content: c.descricao },
    { property: "og:title", content: c.titulo },
    { property: "og:description", content: c.descricao },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ],
});

function Cta({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <Button
      asChild
      size="lg"
      className={`h-auto min-h-14 whitespace-normal rounded-full px-8 py-3 text-base ${className}`}
    >
      <Link to="/auth" search={{ modo: "criar" }}>
        {children} <ArrowRight className="ml-2 h-5 w-5 shrink-0" />
      </Link>
    </Button>
  );
}

function Tablet({ midia }: { midia: string }) {
  return (
    <div className="mx-auto w-full max-w-[320px] rounded-[1.75rem] bg-primary p-2.5 shadow-[var(--shadow-lift)] md:max-w-4xl md:rounded-[2.25rem] md:p-3.5">
      <picture>
        <source media="(max-width: 767px)" srcSet={`/demo/${midia}/tablet-retrato.jpg${VER}`} />
        <img
          src={`/demo/${midia}/tablet.jpg${VER}`}
          alt="Agenda do dia no Marrqá, em um tablet"
          width={1770}
          height={1230}
          className="block h-auto w-full rounded-[1.2rem] md:rounded-[1.4rem]"
        />
      </picture>
    </div>
  );
}

/** Vídeo em moldura de celular ou tablet; só toca quando está na tela. */
function Demo({
  pasta,
  nome,
  alt,
  celular,
}: {
  pasta: string;
  nome: string;
  alt: string;
  celular?: boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      v.controls = true;
      return;
    }
    const obs = new IntersectionObserver(
      ([e]) =>
        e?.isIntersecting
          ? void v.play().catch((erro: DOMException) => {
              // Pausar durante o carregamento não é bloqueio; só mostra controles se o navegador proibir.
              if (erro.name === "NotAllowedError") v.controls = true;
            })
          : v.pause(),
      { threshold: 0.35 },
    );
    obs.observe(v);
    return () => obs.disconnect();
  }, [pasta, nome]);
  return (
    <div
      className={`mx-auto bg-primary shadow-[var(--shadow-lift)] ring-1 ring-primary-foreground/15 ${celular ? "max-w-[270px] rounded-[2.4rem] p-2" : "w-full rounded-[1.4rem] p-2 md:p-2.5"}`}
    >
      <video
        ref={ref}
        src={`/demo/${pasta}/${nome}.mp4${VER}`}
        poster={`/demo/${pasta}/${nome}.jpg${VER}`}
        aria-label={alt}
        width={celular ? 586 : 1280}
        height={celular ? 1170 : 890}
        className={`block h-auto w-full ${celular ? "rounded-[1.9rem]" : "rounded-[0.9rem]"}`}
        muted
        loop
        playsInline
        preload="none"
      />
    </div>
  );
}

function Titulo({ children, apoio }: { children: ReactNode; apoio?: string }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <h2 className="text-balance font-display text-3xl font-bold tracking-tight md:text-4xl">
        {children}
      </h2>
      {apoio && <p className="mt-3 text-balance text-muted-foreground">{apoio}</p>}
    </div>
  );
}

const modulos = (c: PaginaNicho) => [
  {
    video: "agendamento",
    celular: true,
    icone: CalendarCheck,
    nome: "Agendamento online",
    texto: c.entregas.agenda,
    beneficio: "Você recebe marcações sem responder uma mensagem.",
  },
  {
    video: "agenda",
    celular: false,
    icone: CalendarDays,
    nome: "Agenda da equipe",
    texto: c.entregas.painel,
    beneficio: "Fim do horário marcado em dobro.",
  },
  {
    video: "loja",
    celular: true,
    icone: ShoppingBag,
    nome: "Loja vitrine",
    texto: c.entregas.loja,
    beneficio: "Seus produtos à vista na hora de agendar.",
  },
  {
    video: "clientes",
    celular: false,
    icone: Users,
    nome: "Clientes e fidelidade",
    texto: "Histórico de cada cliente, pontos e quem está há tempo sem voltar.",
    beneficio: "Você sabe quem chamar de volta.",
  },
  {
    video: "financeiro",
    celular: false,
    icone: Wallet,
    nome: "Financeiro",
    texto: "Faturamento, despesas e comissões calculados a partir da agenda e da loja.",
    beneficio: "Saiba quanto sobrou no mês.",
  },
];

const PASSOS = [
  ["Cadastre", "Seus serviços, equipe e horários."],
  ["Compartilhe", "O seu link no Instagram e no WhatsApp."],
  ["Atenda", "Os horários entram sozinhos na agenda."],
];

function Modulos({ c }: { c: PaginaNicho }) {
  return (
    <div id="funcionalidades">
      {modulos(c).map((m, i) => {
        const escuro = m.video === "financeiro";
        const fundo = escuro
          ? "bg-primary text-primary-foreground"
          : i % 2
            ? "bg-background"
            : "bg-muted/50";
        const apagado = escuro ? "text-primary-foreground/70" : "text-muted-foreground";
        return (
          <section key={m.video} className={`px-5 py-16 md:py-24 ${fundo}`}>
            <div
              className={`mx-auto grid max-w-6xl items-center gap-9 md:gap-14 ${m.celular ? "md:grid-cols-2" : i % 2 ? "md:grid-cols-[3fr_2fr]" : "md:grid-cols-[2fr_3fr]"}`}
            >
              <div className={`text-center md:text-left ${i % 2 ? "md:order-2" : ""}`}>
                <p
                  className={`flex items-center justify-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] md:justify-start ${apagado}`}
                >
                  <m.icone className="h-4 w-4" /> Módulo {String(i + 1).padStart(2, "0")}
                </p>
                <h3 className="mt-3 font-display text-3xl font-bold tracking-tight">{m.nome}</h3>
                <p className={`mt-3 text-balance ${apagado}`}>{m.texto}</p>
                <p className="mt-5 inline-flex items-start gap-2 text-left font-semibold">
                  <Check className="mt-1 h-4 w-4 shrink-0 text-success" /> {m.beneficio}
                </p>
              </div>
              <div className="min-w-0">
                <Demo
                  pasta={c.midia}
                  nome={m.video}
                  alt={`Demonstração: ${m.nome}`}
                  celular={m.celular}
                />
              </div>
            </div>
          </section>
        );
      })}
      <p className="px-5 py-4 text-center text-xs text-muted-foreground">
        Telas reais do sistema, com dados de exemplo.
      </p>
    </div>
  );
}

function Anual() {
  const anual = PERIODOS.anual;
  const reais = (v: number) => `R$ ${v.toLocaleString("pt-BR")}`;
  const vantagens = [
    {
      icone: PiggyBank,
      nome: `${reais(economia(anual))} no seu bolso`,
      beneficio: "É o que você deixa de pagar em um ano, mais que duas mensalidades.",
    },
    {
      icone: Lock,
      nome: "Preço travado",
      beneficio: "O valor fica fechado pelos 12 meses contratados.",
    },
    {
      icone: ReceiptText,
      nome: "Uma cobrança só",
      beneficio: "Resolve uma vez e não pensa mais nisso o ano inteiro.",
    },
    ...BONUS_ANUAL.map((b) => ({ icone: Gift, nome: `Bônus: ${b.nome}`, beneficio: b.beneficio })),
  ];
  return (
    <section id="anual" className="px-5 py-16 md:py-24">
      <Titulo
        apoio={`${reais(porMes(anual))} por mês em vez de ${reais(PERIODOS.mensal.total)}, com todas as funções.`}
      >
        Por que o plano anual compensa
      </Titulo>
      <ul className="mx-auto mt-10 flex max-w-4xl flex-wrap justify-center gap-4">
        {vantagens.map((v) => (
          <li
            key={v.nome}
            className="w-full rounded-3xl border border-border bg-card p-6 text-center shadow-[var(--shadow-soft)] md:w-[17rem]"
          >
            <v.icone className="mx-auto h-6 w-6" />
            <p className="mt-3 font-display text-lg font-semibold">{v.nome}</p>
            <p className="mt-1 text-sm text-muted-foreground">{v.beneficio}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function PaginaVendas({ c }: { c: PaginaNicho }) {
  const provas = provasDe(c.nicho);
  const zap = `https://wa.me/${WHATSAPP_COMERCIAL}?text=${encodeURIComponent("Olá! Quero conhecer o Marrqá.")}`;

  return (
    <div className="min-h-screen overflow-x-clip bg-background font-sans text-foreground">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
        <span className="flex items-center gap-2 font-display text-lg font-bold">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <LogoMarca />
          </span>
          Marrqá
        </span>
        <Link
          to="/auth"
          search={{ modo: undefined }}
          className="text-sm text-muted-foreground hover:text-foreground"
        >
          Entrar
        </Link>
      </header>

      <main>
        {/* Hero: headline, tablet, subheadline, botão */}
        <section className="px-5 pb-16 pt-4 text-center md:pb-24 md:pt-10">
          <h1 className="mx-auto max-w-3xl text-balance font-display text-[2.25rem] font-bold leading-[1.05] tracking-tight md:text-6xl">
            {c.headline}
          </h1>
          <div className="mt-9 md:mt-12">
            <Tablet midia={c.midia} />
          </div>
          <p className="mx-auto mt-9 max-w-xl text-balance text-base text-muted-foreground md:text-lg">
            {c.subheadline}
          </p>
          <Cta className="mt-7">{c.cta}</Cta>
          <p className="mt-3 text-sm text-muted-foreground">
            Seu cliente não baixa nada. Você cancela quando quiser.
          </p>
        </section>

        <section aria-label="Como funciona" className="border-y border-border px-5 py-10">
          <ol className="mx-auto grid max-w-4xl gap-6 text-center md:grid-cols-3">
            {PASSOS.map(([nome, texto], n) => (
              <li key={nome}>
                <p className="font-display text-lg font-semibold">
                  <span className="mr-2 text-muted-foreground">{n + 1}</span>
                  {nome}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">{texto}</p>
              </li>
            ))}
          </ol>
        </section>

        <Modulos c={c} />

        {provas.length > 0 && (
          <section className="border-t border-border px-5 py-16 md:py-24">
            <Titulo>Quem usa, conta</Titulo>
            <div className="mx-auto mt-10 max-w-5xl columns-1 gap-5 sm:columns-2 lg:columns-3">
              {provas.map((p) => (
                <figure key={p.src} className="mx-auto mb-5 max-w-[320px] break-inside-avoid">
                  <img
                    src={p.src}
                    alt={`Mensagem de cliente: ${p.legenda}`}
                    loading="lazy"
                    className="w-full rounded-2xl border border-border shadow-[var(--shadow-soft)]"
                  />
                  <figcaption className="mt-2 text-center text-sm text-muted-foreground">
                    {p.legenda}
                  </figcaption>
                </figure>
              ))}
            </div>
          </section>
        )}

        <Anual />

        <section id="planos" className="border-t border-border bg-muted/40 px-5 py-16 md:py-24">
          <div className="mx-auto max-w-3xl">
            <Titulo>Escolha seu plano</Titulo>
            <div className="mt-10">
              <PlanosPeriodos
                acao={(p, _atual, destaque) => (
                  <Button
                    asChild
                    size="lg"
                    className="w-full rounded-full"
                    variant={destaque ? "default" : "outline"}
                  >
                    <Link
                      to="/auth"
                      search={{ modo: "criar" }}
                      onClick={() => localStorage.setItem("barbrix_plano", p.id)}
                    >
                      Assinar {p.nome.toLowerCase()}
                    </Link>
                  </Button>
                )}
              />
            </div>
          </div>
        </section>

        <section id="faq" className="px-5 py-16 md:py-24">
          <div className="mx-auto max-w-2xl">
            <Titulo>Perguntas frequentes</Titulo>
            <Accordion type="single" collapsible className="mt-8">
              {c.faq.map((f) => (
                <AccordionItem key={f.p} value={f.p}>
                  <AccordionTrigger className="text-left">{f.p}</AccordionTrigger>
                  <AccordionContent className="text-muted-foreground">{f.r}</AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </div>
        </section>

        <section className="bg-primary px-5 py-16 text-center text-primary-foreground md:py-20">
          <h2 className="mx-auto max-w-xl text-balance font-display text-3xl font-bold tracking-tight md:text-4xl">
            Sua próxima marcação pode chegar sozinha.
          </h2>
          <Button
            asChild
            size="lg"
            variant="secondary"
            className="mt-7 h-auto min-h-14 whitespace-normal rounded-full px-8 py-3 text-base"
          >
            <Link to="/auth" search={{ modo: "criar" }}>
              {c.cta} <ArrowRight className="ml-2 h-5 w-5 shrink-0" />
            </Link>
          </Button>
        </section>
      </main>

      <footer className="px-5 py-10 text-center text-sm text-muted-foreground">
        <nav
          aria-label="Por tipo de negócio"
          className="flex flex-wrap justify-center gap-x-5 gap-y-2"
        >
          {Object.values(PAGINAS)
            .filter((p) => p.nicho !== "geral" && p.nicho !== c.nicho)
            .map((p) => (
              <Link key={p.rota} to={p.rota} className="hover:text-foreground">
                {p.rotulo}
              </Link>
            ))}
        </nav>
        <p className="mt-4 flex flex-wrap justify-center gap-x-5 gap-y-2">
          <a href={zap} target="_blank" rel="noopener noreferrer" className="hover:text-foreground">
            WhatsApp
          </a>
          <a href={`mailto:${EMAIL}`} className="hover:text-foreground">
            {EMAIL}
          </a>
          <Link to="/instalar" className="hover:text-foreground">
            Baixar o app
          </Link>
          <Link to="/termos" className="hover:text-foreground">
            Termos
          </Link>
          <Link to="/privacidade" className="hover:text-foreground">
            Privacidade
          </Link>
        </p>
        <p className="mt-4">© Marrqá</p>
      </footer>
    </div>
  );
}
