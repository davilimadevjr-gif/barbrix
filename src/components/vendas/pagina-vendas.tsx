import { useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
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
import { PAGINAS, provasDe, type PaginaNicho } from "@/lib/vendas";

const EMAIL = "davilimadevjr@gmail.com";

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

function Celular({ src, alt, className = "" }: { src: string; alt: string; className?: string }) {
  return (
    <div
      className={`overflow-hidden rounded-[2rem] border-[6px] border-primary bg-card shadow-[var(--shadow-lift)] ${className}`}
    >
      <img src={src} alt={alt} width={780} height={1560} className="block h-auto w-full" />
    </div>
  );
}

function Tela({ src, alt, className = "" }: { src: string; alt: string; className?: string }) {
  return (
    <div
      className={`overflow-hidden rounded-xl border-[6px] border-primary bg-card shadow-[var(--shadow-lift)] ${className}`}
    >
      <img
        src={src}
        alt={alt}
        width={1600}
        height={1000}
        loading="lazy"
        className="block h-auto w-full"
      />
    </div>
  );
}

function Titulo({ children }: { children: ReactNode }) {
  return (
    <h2 className="text-balance text-center font-display text-3xl font-bold tracking-tight md:text-4xl">
      {children}
    </h2>
  );
}

function Entrega({
  titulo,
  texto,
  visual,
  inverter,
}: {
  titulo: string;
  texto: string;
  visual: ReactNode;
  inverter?: boolean;
}) {
  return (
    <div className="grid items-center gap-6 md:grid-cols-2 md:gap-14">
      <div className={`text-center md:text-left ${inverter ? "md:order-2" : ""}`}>
        <h3 className="font-display text-2xl font-bold tracking-tight">{titulo}</h3>
        <p className="mt-2 text-muted-foreground">{texto}</p>
      </div>
      <div className="min-w-0">{visual}</div>
    </div>
  );
}

function Balao({ children, meu }: { children: ReactNode; meu?: boolean }) {
  return (
    <p
      className={`w-fit max-w-[85%] rounded-2xl px-4 py-2.5 text-sm shadow-[var(--shadow-soft)] ${meu ? "ml-auto bg-success/15" : "bg-card"}`}
    >
      {children}
    </p>
  );
}

function Video({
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
  return (
    <div
      className={`mx-auto overflow-hidden border-[6px] border-primary bg-card shadow-[var(--shadow-lift)] ${celular ? "max-w-[280px] rounded-[2rem]" : "rounded-xl"}`}
    >
      <video
        key={`${pasta}/${nome}`}
        src={`/demo/${pasta}/${nome}.mp4?v=2`}
        poster={`/demo/${pasta}/${nome}.jpg?v=2`}
        aria-label={alt}
        className="block h-auto w-full"
        width={celular ? 390 : 1280}
        height={celular ? 780 : 800}
        autoPlay
        muted
        loop
        playsInline
        controls
        preload="metadata"
      />
    </div>
  );
}

function Demonstracao({ c }: { c: PaginaNicho }) {
  // Financeiro e clientes só foram gravados na demonstração geral.
  const videos = [
    { nome: "agendamento", rotulo: "Cliente agendando", celular: true },
    { nome: "agenda", rotulo: "Sua agenda", celular: false },
    { nome: "loja", rotulo: "Loja", celular: true },
    ...(c.midia === "geral"
      ? [
          { nome: "clientes", rotulo: "Clientes", celular: false },
          { nome: "financeiro", rotulo: "Financeiro", celular: false },
        ]
      : []),
  ];
  const [atual, setAtual] = useState(videos[0]!);
  return (
    <section id="demonstracao" className="px-5 py-16 md:py-24">
      <div className="mx-auto max-w-4xl">
        <Titulo>Veja funcionando</Titulo>
        <div
          className="mt-8 flex flex-wrap justify-center gap-2"
          role="group"
          aria-label="Escolha o vídeo"
        >
          {videos.map((v) => (
            <Button
              key={v.nome}
              size="sm"
              className="rounded-full"
              variant={atual.nome === v.nome ? "default" : "outline"}
              aria-pressed={atual.nome === v.nome}
              onClick={() => setAtual(v)}
            >
              {v.rotulo}
            </Button>
          ))}
        </div>
        <div className="mt-8">
          <Video
            pasta={c.midia}
            nome={atual.nome}
            alt={`Gravação do sistema: ${atual.rotulo}`}
            celular={atual.celular}
          />
        </div>
        <p className="mt-3 text-center text-xs text-muted-foreground">
          Gravação do sistema com dados de exemplo.
        </p>
      </div>
    </section>
  );
}

export function PaginaVendas({ c }: { c: PaginaNicho }) {
  const m = `/demo/${c.midia}`;
  const provas = provasDe(c.nicho);
  const zap = `https://wa.me/${WHATSAPP_COMERCIAL}?text=${encodeURIComponent("Olá! Quero conhecer o Marrqá.")}`;
  const link = `barbrix.lovable.app/b/${c.exemplo.slug}`;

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
        {/* Hero: headline, mockup, subheadline, botão */}
        <section className="px-5 pb-16 pt-4 text-center md:pt-10">
          <h1 className="mx-auto max-w-3xl text-balance font-display text-[2rem] font-bold leading-[1.1] tracking-tight md:text-5xl">
            {c.headline}
          </h1>
          <div className="relative mx-auto mt-10 max-w-3xl">
            <Tela
              src={`${m}/agenda.jpg?v=2`}
              alt="Agenda do dia no painel do Marrqá"
              className="hidden w-[86%] md:block"
            />
            <Celular
              src={`${m}/agendamento.jpg?v=2`}
              alt="Página de agendamento aberta no celular"
              className="mx-auto w-[220px] md:absolute md:-bottom-6 md:right-0 md:w-[200px]"
            />
          </div>
          <p className="mx-auto mt-12 max-w-xl text-balance text-base text-muted-foreground md:text-lg">
            {c.subheadline}
          </p>
          <Cta className="mt-7">{c.cta}</Cta>
        </section>

        <section className="border-t border-border bg-muted/40 px-5 py-16 md:py-24">
          <div className="mx-auto max-w-5xl space-y-20">
            <Titulo>O que você recebe</Titulo>
            <Entrega
              titulo="Agendamento online 24 horas"
              texto={c.entregas.agenda}
              visual={
                <Celular
                  src={`${m}/agendamento.jpg?v=2`}
                  alt="Escolha de profissional e serviço"
                  className="mx-auto max-w-[240px]"
                />
              }
            />
            <Entrega
              inverter
              titulo="Um link só seu"
              texto={c.entregas.link}
              visual={
                <div
                  className="mx-auto max-w-sm space-y-2 rounded-3xl border border-border bg-muted p-4"
                  aria-label="Exemplo de conversa em que o link é enviado"
                >
                  <Balao>Oi! Tem horário hoje?</Balao>
                  <Balao meu>
                    Tem sim, {c.exemplo.cliente}! Escolhe aqui:{" "}
                    <span className="break-all font-medium underline">{link}</span>
                  </Balao>
                  <Balao>Pronto, marquei! 🙌</Balao>
                </div>
              }
            />
            <Entrega
              titulo="Loja vitrine"
              texto={c.entregas.loja}
              visual={
                <Celular
                  src={`${m}/loja.jpg?v=2`}
                  alt="Vitrine de produtos na página do estabelecimento"
                  className="mx-auto max-w-[240px]"
                />
              }
            />
            <Entrega
              inverter
              titulo="Agenda da equipe"
              texto={c.entregas.painel}
              visual={<Tela src={`${m}/agenda.jpg?v=2`} alt="Painel com a agenda do dia" />}
            />
            <Entrega
              titulo="Lembretes no WhatsApp"
              texto="O cliente recebe o aviso e pode confirmar ou cancelar ali mesmo."
              visual={
                <div
                  className="mx-auto max-w-sm rounded-3xl border border-border bg-muted p-4"
                  aria-label="Exemplo de lembrete"
                >
                  <Balao>
                    Olá {c.exemplo.cliente}! Lembrete do seu horário na {c.exemplo.nome}:{" "}
                    {c.exemplo.servico} amanhã às 14:30.
                  </Balao>
                  <div className="mt-2 grid max-w-[85%] grid-cols-2 gap-2 text-center text-sm font-medium">
                    <span className="rounded-xl bg-card py-2 shadow-[var(--shadow-soft)]">
                      Confirmar
                    </span>
                    <span className="rounded-xl bg-card py-2 shadow-[var(--shadow-soft)]">
                      Cancelar
                    </span>
                  </div>
                </div>
              }
            />
            <Entrega
              inverter
              titulo="Clientes e dinheiro sob controle"
              texto="Histórico, fidelidade, comissões e quanto entrou no mês."
              visual={
                <div className="space-y-3">
                  <Tela
                    src="/demo/geral/financeiro.jpg?v=2"
                    alt="Painel financeiro com faturamento e despesas"
                  />
                  <Tela src="/demo/geral/clientes.jpg?v=2" alt="Lista de clientes com histórico" />
                </div>
              }
            />
          </div>
        </section>

        <Demonstracao c={c} />

        {provas.length > 0 && (
          <section className="border-t border-border px-5 py-16 md:py-24">
            <Titulo>O que os clientes mandam para a gente</Titulo>
            <div className="mx-auto mt-10 flex max-w-5xl flex-wrap items-start justify-center gap-5">
              {provas.map((p) => (
                <figure key={p.src} className="w-full max-w-[300px]">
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
