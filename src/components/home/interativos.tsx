import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowUp, Bot, CalendarCheck, Check, Menu, MessageCircle, Star, Wallet, Store, ShoppingBag, Globe, X } from "lucide-react";
import { Button } from "@/components/ui/button";

function useMovimentoReduzido() {
  const [r, setR] = useState(false);
  useEffect(() => {
    const m = window.matchMedia("(prefers-reduced-motion: reduce)");
    setR(m.matches);
    const f = () => setR(m.matches);
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);
  return r;
}

function useVisivel<T extends Element>(uma = true) {
  const ref = useRef<T>(null);
  const [vis, setVis] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const o = new IntersectionObserver(([e]) => {
      if (e?.isIntersecting) {
        setVis(true);
        if (uma) o.disconnect();
      } else if (!uma) setVis(false);
    }, { threshold: 0.15 });
    o.observe(el);
    return () => o.disconnect();
  }, [uma]);
  return [ref, vis] as const;
}

export function Revelar({ children, atraso = 0, className = "" }: { children: ReactNode; atraso?: number; className?: string }) {
  const [ref, vis] = useVisivel<HTMLDivElement>();
  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${atraso}ms` }}
      className={`transition-all duration-700 ease-out motion-reduce:transition-none ${vis ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0 motion-reduce:translate-y-0 motion-reduce:opacity-100"} ${className}`}
    >
      {children}
    </div>
  );
}

export function PalavraRotativa({ palavras }: { palavras: string[] }) {
  const [i, setI] = useState(0);
  const reduz = useMovimentoReduzido();
  useEffect(() => {
    if (reduz) return;
    const t = setInterval(() => setI((x) => (x + 1) % palavras.length), 2200);
    return () => clearInterval(t);
  }, [reduz, palavras.length]);
  return (
    <span className="relative inline-block text-brand">
      <span key={i} className="inline-block animate-palavra">{palavras[i]}</span>
    </span>
  );
}

export function HeroInclinado({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduz = useMovimentoReduzido();
  const [t, setT] = useState({ x: 0, y: 0 });
  return (
    <div
      ref={ref}
      className="relative [perspective:1200px]"
      onMouseMove={(e) => {
        if (reduz || !ref.current) return;
        const r = ref.current.getBoundingClientRect();
        setT({ x: ((e.clientY - r.top) / r.height - 0.5) * -8, y: ((e.clientX - r.left) / r.width - 0.5) * 10 });
      }}
      onMouseLeave={() => setT({ x: 0, y: 0 })}
    >
      <div className="animate-flutuar motion-reduce:animate-none">
        <div style={{ transform: `rotateX(${t.x}deg) rotateY(${t.y}deg)` }} className="transition-transform duration-300 ease-out">
          {children}
        </div>
      </div>
    </div>
  );
}

const nomes = ["Ana", "Bruno", "Carla", "Diego", "Elisa", "Felipe", "Gabi", "Hugo"];
const servicosPorSeg: Record<string, string[]> = {
  Barbearia: ["Corte", "Barba", "Corte + barba", "Pigmentação"],
  Salão: ["Escova", "Coloração", "Manicure", "Corte feminino"],
  Estética: ["Limpeza de pele", "Drenagem", "Design de sobrancelha", "Massagem"],
  Pet: ["Banho", "Tosa", "Banho + tosa", "Hidratação"],
  Clínica: ["Consulta", "Retorno", "Avaliação", "Fisioterapia"],
  Estúdio: ["Tatuagem", "Piercing", "Aula", "Ensaio"],
};
export const segmentos = Object.keys(servicosPorSeg);

export function AgendaDemo({ segmento }: { segmento: string }) {
  const servicos = servicosPorSeg[segmento] ?? servicosPorSeg["Barbearia"]!;
  const [itens, setItens] = useState(() => [
    { h: "09:00", n: "Ana", s: 0, novo: false },
    { h: "10:30", n: "Bruno", s: 1, novo: false },
    { h: "14:00", n: "Carla", s: 2, novo: false },
  ]);
  const [agora, setAgora] = useState(20);
  const reduz = useMovimentoReduzido();
  const horas = ["09:00", "09:30", "10:00", "10:30", "11:00", "11:30", "14:00", "14:30", "15:00", "15:30", "16:00", "17:00"];
  const adicionar = () =>
    setItens((l) => {
      const livres = horas.filter((h) => !l.some((x) => x.h === h));
      if (!livres.length) return l.slice(-3).map((x) => ({ ...x, novo: false }));
      const h = livres[Math.floor(Math.random() * livres.length)]!;
      return [...l.map((x) => ({ ...x, novo: false })), { h, n: nomes[Math.floor(Math.random() * nomes.length)]!, s: Math.floor(Math.random() * 4), novo: true }]
        .sort((a, b) => a.h.localeCompare(b.h))
        .slice(-6);
    });
  useEffect(() => {
    if (reduz) return;
    const a = setInterval(adicionar, 3500);
    const b = setInterval(() => setAgora((x) => (x >= 90 ? 10 : x + 1)), 300);
    return () => { clearInterval(a); clearInterval(b); };
  }, [reduz]);
  return (
    <div className="rounded-3xl border border-border bg-card p-5 shadow-[var(--shadow-lift)]">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs text-muted-foreground">Agenda de hoje · {segmento}</p>
          <p className="font-display text-lg font-bold">{itens.length} agendamentos</p>
        </div>
        <span className="flex items-center gap-1.5 rounded-full bg-success/15 px-2.5 py-1 text-xs font-medium text-success">
          <span className="h-2 w-2 animate-pulse rounded-full bg-success" /> Ao vivo
        </span>
      </div>
      <div className="relative mt-4 space-y-2">
        <div className="pointer-events-none absolute inset-x-0 z-10 flex items-center transition-all duration-300" style={{ top: `${agora}%` }}>
          <span className="h-2 w-2 rounded-full bg-destructive" />
          <span className="h-0.5 flex-1 bg-destructive" />
        </div>
        {itens.map((x) => (
          <div key={x.h} className={`flex items-center gap-3 rounded-xl border border-border bg-background p-3 text-sm ${x.novo ? "animate-entrar border-brand" : ""}`}>
            <span className="w-12 font-mono text-xs text-muted-foreground">{x.h}</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-soft text-xs font-bold">{x.n[0]}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{x.n}</p>
              <p className="truncate text-xs text-muted-foreground">{servicos[x.s]}</p>
            </div>
            {x.novo && <span className="rounded-full bg-brand px-2 py-0.5 text-[10px] font-semibold text-brand-foreground">Novo</span>}
          </div>
        ))}
      </div>
      <Button variant="outline" size="sm" className="mt-4 w-full rounded-full" onClick={adicionar}>
        <CalendarCheck className="mr-1 h-4 w-4" /> Simular agendamento
      </Button>
    </div>
  );
}

export function SeletorSegmento({ valor, onChange }: { valor: string; onChange: (s: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {segmentos.map((s) => (
        <button
          key={s}
          type="button"
          onClick={() => onChange(s)}
          className={`rounded-full border px-4 py-1.5 text-sm transition-all ${valor === s ? "border-primary bg-primary text-primary-foreground scale-105" : "border-border bg-card hover:border-foreground/40"}`}
        >
          {s}
        </button>
      ))}
    </div>
  );
}

function Contador({ ate, prefixo = "", sufixo = "" }: { ate: number; prefixo?: string | undefined; sufixo?: string | undefined }) {
  const [ref, vis] = useVisivel<HTMLSpanElement>();
  const [v, setV] = useState(0);
  useEffect(() => {
    if (!vis) return;
    let n = 0;
    const passo = Math.max(1, Math.ceil(ate / 30));
    const t = setInterval(() => {
      n = Math.min(ate, n + passo);
      setV(n);
      if (n >= ate) clearInterval(t);
    }, 30);
    return () => clearInterval(t);
  }, [vis, ate]);
  return <span ref={ref}>{prefixo}{v}{sufixo}</span>;
}

export function Numeros() {
  const itens = [
    { ate: 24, sufixo: "h", texto: "de agendamento online, todos os dias" },
    { ate: 2, texto: "lembretes automáticos por horário no WhatsApp" },
    { ate: 1, texto: "link para agenda, loja e vitrine" },
    { ate: 0, prefixo: "R$ ", texto: "de taxa de setup" },
  ];
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
      {itens.map((i, k) => (
        <Revelar key={i.texto} atraso={k * 100}>
          <div className="rounded-2xl border border-border bg-background p-5 text-center">
            <p className="font-display text-4xl font-bold text-brand"><Contador ate={i.ate} prefixo={i.prefixo} sufixo={i.sufixo} /></p>
            <p className="mt-1 text-xs text-muted-foreground md:text-sm">{i.texto}</p>
          </div>
        </Revelar>
      ))}
    </div>
  );
}

const abas = [
  { id: "agenda", nome: "Agenda", icon: CalendarCheck, titulo: "Agenda que se organiza sozinha", texto: "Dia e semana por profissional, arrastar para remarcar, bloqueios e linha do agora.", itens: ["Sem horários duplicados", "Encaixe fora da grade", "Lembretes automáticos"] },
  { id: "pagina", nome: "Página pública", icon: Globe, titulo: "Sua marca em um link", texto: "Logo, banner, cor, redes sociais e como chegar. O cliente agenda em poucos toques.", itens: ["Vitrine dos profissionais", "Mapa e rotas", "Sem instalar app"] },
  { id: "loja", nome: "Loja", icon: ShoppingBag, titulo: "Venda junto com o horário", texto: "Produtos com fotos, promoções e selo de mais vendido, com estoque controlado.", itens: ["Preço de/por", "Retirada no local", "Pedidos no painel"] },
  { id: "ia", nome: "Atendente IA", icon: Bot, titulo: "Atendimento 24h no WhatsApp", texto: "A IA responde, mostra horários livres e agenda pelo cliente.", itens: ["Agenda e remarca", "Passa para a equipe", "Fidelidade por mensagem"] },
  { id: "fin", nome: "Financeiro", icon: Wallet, titulo: "Números claros do negócio", texto: "Faturamento, comissões, ranking da equipe e clientes recorrentes.", itens: ["Gráficos por período", "Comissões automáticas", "Exportar CSV"] },
];

export function AbasDiferenciais({ previa }: { previa: Record<string, ReactNode> }) {
  const [ativa, setAtiva] = useState("agenda");
  const a = abas.find((x) => x.id === ativa)!;
  return (
    <div>
      <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-2" role="tablist">
        {abas.map((x) => (
          <button
            key={x.id}
            role="tab"
            aria-selected={ativa === x.id}
            onClick={() => setAtiva(x.id)}
            className={`flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm transition-all ${ativa === x.id ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background hover:border-foreground/40"}`}
          >
            <x.icon className="h-4 w-4" /> {x.nome}
          </button>
        ))}
      </div>
      <div key={a.id} className="mt-6 grid animate-entrar items-center gap-8 md:grid-cols-2">
        <div>
          <h3 className="font-display text-2xl font-bold md:text-3xl">{a.titulo}</h3>
          <p className="mt-3 text-muted-foreground">{a.texto}</p>
          <ul className="mt-5 space-y-2 text-sm">
            {a.itens.map((i) => <li key={i} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 text-success" /> {i}</li>)}
          </ul>
        </div>
        <div>{previa[a.id] ?? <PreviaSimples icon={a.id === "pagina" ? Store : a.icon} titulo={a.nome} />}</div>
      </div>
    </div>
  );
}

function PreviaSimples({ icon: I, titulo }: { icon: typeof Store; titulo: string }) {
  return (
    <div className="rounded-3xl border border-border bg-background p-6 shadow-[var(--shadow-soft)]">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft"><I className="h-5 w-5" /></span>
        <p className="font-display font-semibold">{titulo}</p>
      </div>
      <div className="mt-5 space-y-3">
        {[80, 60, 90, 45].map((w, k) => (
          <div key={k} className="flex items-center gap-3">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
              <div className="h-full animate-barra rounded-full bg-brand" style={{ width: `${w}%`, animationDelay: `${k * 120}ms` }} />
            </div>
            <span className="w-10 text-right text-xs text-muted-foreground">{w}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}

const conversa = [
  { de: "c", t: "Oi! Tem horário amanhã à tarde?" },
  { de: "ia", t: "Oi! Amanhã tenho 14:00, 15:30 e 17:00. Qual prefere?" },
  { de: "c", t: "15:30, por favor" },
  { de: "ia", t: "Pronto! Agendado para amanhã às 15:30. Te lembro antes ✅" },
];
export function ChatIA() {
  const [ref, vis] = useVisivel<HTMLDivElement>(false);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!vis) return;
    setN(0);
    let k = 0;
    const t = setInterval(() => {
      k++;
      setN(k);
      if (k >= conversa.length) clearInterval(t);
    }, 1200);
    return () => clearInterval(t);
  }, [vis]);
  return (
    <div ref={ref} className="mx-auto max-w-sm rounded-3xl border border-border bg-background p-4 shadow-[var(--shadow-lift)]">
      <div className="flex items-center gap-2 border-b border-border pb-3">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-success text-primary-foreground"><Bot className="h-4 w-4" /></span>
        <div><p className="text-sm font-semibold">Atendente IA</p><p className="text-xs text-success">online</p></div>
      </div>
      <div className="mt-3 min-h-56 space-y-2">
        {conversa.slice(0, n).map((m, k) => (
          <div key={k} className={`flex animate-entrar ${m.de === "c" ? "justify-end" : ""}`}>
            <p className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${m.de === "c" ? "bg-success/20" : "bg-muted"}`}>{m.t}</p>
          </div>
        ))}
        {n < conversa.length && vis && (
          <div className="flex gap-1 px-2 py-1">
            {[0, 1, 2].map((d) => <span key={d} className="h-2 w-2 animate-bounce rounded-full bg-muted-foreground/50" style={{ animationDelay: `${d * 150}ms` }} />)}
          </div>
        )}
      </div>
    </div>
  );
}

export function Carrossel({ itens }: { itens: { nome: string; barbearia: string; texto: string }[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pausa, setPausa] = useState(false);
  const [atual, setAtual] = useState(0);
  const reduz = useMovimentoReduzido();
  useEffect(() => {
    if (reduz || pausa) return;
    const t = setInterval(() => {
      const el = ref.current;
      if (!el) return;
      const prox = (atual + 1) % itens.length;
      const filho = el.children[prox] as HTMLElement | undefined;
      if (filho) el.scrollTo({ left: filho.offsetLeft - el.offsetLeft, behavior: "smooth" });
      setAtual(prox);
    }, 4000);
    return () => clearInterval(t);
  }, [reduz, pausa, atual, itens.length]);
  return (
    <div onMouseEnter={() => setPausa(true)} onMouseLeave={() => setPausa(false)} onTouchStart={() => setPausa(true)}>
      <div ref={ref} className="flex snap-x snap-mandatory gap-5 overflow-x-auto pb-4 [scrollbar-width:none]">
        {itens.map((d) => (
          <figure key={d.nome} className="w-[85%] shrink-0 snap-start rounded-2xl border border-border bg-background p-6 sm:w-[60%] md:w-[calc(33.333%-14px)]">
            <div className="flex gap-0.5">{Array.from({ length: 5 }).map((_, i) => <Star key={i} className="h-4 w-4 fill-brand text-brand" />)}</div>
            <blockquote className="mt-3 text-sm">"{d.texto}"</blockquote>
            <figcaption className="mt-4 text-xs text-muted-foreground">{d.nome} · {d.barbearia}</figcaption>
          </figure>
        ))}
      </div>
      <div className="mt-2 flex justify-center gap-2">
        {itens.map((d, k) => (
          <button key={d.nome} aria-label={`Depoimento ${k + 1}`} onClick={() => {
            const f = ref.current?.children[k] as HTMLElement | undefined;
            if (f && ref.current) ref.current.scrollTo({ left: f.offsetLeft - ref.current.offsetLeft, behavior: "smooth" });
            setAtual(k);
          }} className={`h-2 rounded-full transition-all ${atual === k ? "w-6 bg-brand" : "w-2 bg-muted-foreground/30"}`} />
        ))}
      </div>
    </div>
  );
}

export function WhatsappFlutuante({ href }: { href: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" aria-label="Falar no WhatsApp"
      className="fixed right-4 bottom-4 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-success text-primary-foreground shadow-[var(--shadow-lift)] transition-transform hover:scale-110 md:hidden">
      <MessageCircle className="h-6 w-6" />
    </a>
  );
}

export function ProgressoLeitura() {
  const [p, setP] = useState(0);
  useEffect(() => {
    const f = () => {
      const h = document.documentElement;
      setP(h.scrollHeight > h.clientHeight ? (h.scrollTop / (h.scrollHeight - h.clientHeight)) * 100 : 0);
    };
    f();
    window.addEventListener("scroll", f, { passive: true });
    return () => window.removeEventListener("scroll", f);
  }, []);
  return (
    <>
      <div className="fixed inset-x-0 top-0 z-[60] h-0.5 bg-transparent"><div className="h-full bg-brand transition-[width] duration-100" style={{ width: `${p}%` }} /></div>
      {p > 15 && (
        <button aria-label="Voltar ao topo" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          className="fixed right-4 bottom-20 z-50 flex h-11 w-11 animate-entrar items-center justify-center rounded-full border border-border bg-card shadow-[var(--shadow-soft)] md:bottom-6">
          <ArrowUp className="h-4 w-4" />
        </button>
      )}
    </>
  );
}

export function MenuMobile({ links }: { links: { href: string; nome: string }[] }) {
  const [aberto, setAberto] = useState(false);
  return (
    <div className="md:hidden">
      <Button variant="ghost" size="icon" aria-label="Abrir menu" aria-expanded={aberto} onClick={() => setAberto((x) => !x)}>
        {aberto ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
      </Button>
      {aberto && (
        <nav className="absolute inset-x-0 top-full animate-entrar border-b border-border bg-background px-5 py-3 shadow-[var(--shadow-soft)]">
          {links.map((l) => (
            <a key={l.href} href={l.href} onClick={() => setAberto(false)} className="block rounded-lg px-2 py-3 text-base hover:bg-muted">{l.nome}</a>
          ))}
        </nav>
      )}
    </div>
  );
}

export function Simulador() {
  const [atend, setAtend] = useState(200);
  const [preco, setPreco] = useState(45);
  const [taxa, setTaxa] = useState(15);
  const perdido = Math.round(atend * (taxa / 100) * preco);
  const recupera = Math.round(perdido * 0.5);
  const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
  const Faixa = ({ rot, v, set, min, max, passo, fmt }: { rot: string; v: number; set: (n: number) => void; min: number; max: number; passo: number; fmt: string }) => (
    <label className="block">
      <span className="flex justify-between text-sm"><span>{rot}</span><span className="font-semibold">{fmt}</span></span>
      <input type="range" min={min} max={max} step={passo} value={v} onChange={(e) => set(Number(e.target.value))} className="mt-2 w-full accent-[var(--brand)]" />
    </label>
  );
  return (
    <div className="grid gap-6 rounded-3xl border border-border bg-card p-6 md:grid-cols-2 md:p-8">
      <div className="space-y-5">
        <Faixa rot="Atendimentos por mês" v={atend} set={setAtend} min={20} max={1000} passo={10} fmt={String(atend)} />
        <Faixa rot="Preço médio" v={preco} set={setPreco} min={10} max={300} passo={5} fmt={brl(preco)} />
        <Faixa rot="Clientes que faltam" v={taxa} set={setTaxa} min={0} max={40} passo={1} fmt={`${taxa}%`} />
      </div>
      <div className="flex flex-col justify-center rounded-2xl bg-brand-soft p-6 text-center">
        <p className="text-sm text-muted-foreground">Você deixa de ganhar por mês com faltas</p>
        <p className="font-display text-4xl font-bold">{brl(perdido)}</p>
        <p className="mt-4 text-sm text-muted-foreground">Se os lembretes evitarem metade das faltas</p>
        <p className="font-display text-3xl font-bold text-success">+{brl(recupera)}</p>
        <p className="mt-4 text-xs text-muted-foreground">Estimativa ilustrativa; o resultado real varia por negócio.</p>
      </div>
    </div>
  );
}

export function ComoFunciona() {
  const [ref, vis] = useVisivel<HTMLDivElement>();
  const passos = [
    { t: "Cadastre seu negócio", d: "Crie a conta, escolha o segmento e adicione serviços e profissionais." },
    { t: "Personalize sua página", d: "Logo, cores, horários, loja e redes sociais em poucos minutos." },
    { t: "Compartilhe o link", d: "Coloque na bio e no WhatsApp. Os clientes agendam sozinhos." },
  ];
  return (
    <div ref={ref} className="relative grid gap-8 md:grid-cols-3">
      <div className="absolute top-5 right-[16%] left-[16%] hidden h-0.5 bg-border md:block">
        <div className="h-full bg-brand transition-all duration-[1500ms] ease-out" style={{ width: vis ? "100%" : "0%" }} />
      </div>
      {passos.map((p, k) => (
        <div key={p.t} className="relative text-center transition-all duration-700" style={{ transitionDelay: `${k * 300}ms`, opacity: vis ? 1 : 0, transform: vis ? "none" : "translateY(16px)" }}>
          <span className="relative mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-primary font-display font-bold text-primary-foreground">{k + 1}</span>
          <h3 className="mt-4 font-display text-lg font-semibold">{p.t}</h3>
          <p className="mt-2 text-sm text-muted-foreground">{p.d}</p>
        </div>
      ))}
    </div>
  );
}

export function AntesDepois() {
  const [pos, setPos] = useState(50);
  const antes = ["📒 Caderno rasurado", "💬 40 mensagens sem resposta", "😕 Cliente esqueceu o horário", "❓ Quanto entrou este mês?"];
  const depois = ["📅 Agenda organizada por profissional", "🤖 IA responde no WhatsApp", "🔔 Lembrete automático", "📊 Financeiro em tempo real"];
  const Lista = ({ itens, titulo, cls }: { itens: string[]; titulo: string; cls: string }) => (
    <div className={`absolute inset-0 flex flex-col justify-center gap-3 p-6 md:p-10 ${cls}`}>
      <p className="font-display text-xl font-bold">{titulo}</p>
      {itens.map((i) => <p key={i} className="rounded-xl bg-background/70 px-4 py-3 text-sm">{i}</p>)}
    </div>
  );
  return (
    <div className="relative h-96 overflow-hidden rounded-3xl border border-border select-none">
      <Lista itens={depois} titulo="Com o Operah" cls="bg-brand-soft items-end text-right" />
      <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
        <Lista itens={antes} titulo="Sem o Operah" cls="bg-muted" />
      </div>
      <div className="pointer-events-none absolute inset-y-0 w-1 bg-primary" style={{ left: `calc(${pos}% - 2px)` }}>
        <span className="absolute top-1/2 left-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground">⇆</span>
      </div>
      <input aria-label="Comparar antes e depois" type="range" min={0} max={100} value={pos} onChange={(e) => setPos(Number(e.target.value))} className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0" />
    </div>
  );
}
