import { FotoClientePublica } from "@/components/foto-cliente-publica";
import { guardarTokenCliente } from "@/lib/foto-cliente";
import { createFileRoute, getRouteApi, Link } from "@tanstack/react-router";
import { ERRO_TELEFONE, telefoneValido } from "@/lib/telefone";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Cake, CheckCircle2, Copy, MessageCircle, Sparkles, Star } from "lucide-react";
import { SelecaoServicos } from "@/components/selecao-servicos";
import { fazTodos, resumoPedido, type ItemPedido } from "@/lib/itens";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { agendarPublico, buscarHorariosPublico, salvarAniversarioPublico } from "@/lib/publico.functions";
import { anivLembrado, lembrarAniv } from "@/lib/aniversario";
import { CaptchaInvisivel, type CaptchaRef } from "@/components/captcha-invisivel";
import { ListaEspera } from "@/components/publico/lista-espera";
import { PromocoesPublicas } from "@/components/publico/vitrine";
import { previaDesconto } from "@/lib/divulgacao.functions";
import { brl, dataBR, DIAS_SEMANA, diaDaSemana, diasAPartirDe, hojeISO, prazoTexto } from "@/lib/tipos";
import { cap, termos } from "@/lib/segmentos";
import { useTenant } from "@/lib/tenant";
import { ConfirmacaoAgendamento } from "@/components/confirmacao-agendamento";
import { FaixaVantagens, SeloFidelidade } from "@/components/vitrine-planos";

const rotaBarbearia = getRouteApi("/b/$slug");

export const Route = createFileRoute("/b/$slug/")({
  head: ({ params }) => ({
    meta: [
      { title: `Agendar horário — ${params.slug}` },
      {
        name: "description",
        content:
          "Escolha seu profissional, o serviço e o horário. Leve também os produtos que o profissional usa.",
      },
      { property: "og:title", content: "Agende seu horário" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      {
        property: "og:description",
        content: "Escolha profissional, serviço e horário em menos de um minuto.",
      },
    ],
  }),
  validateSearch: (s: Record<string, unknown>): { servico?: string } => (typeof s["servico"] === "string" ? { servico: s["servico"] } : {}),
  component: Agendar,
});

function Agendar() {
  const { barbearia, barbeiros, servicos, produtos, barbeiroServicos } = useTenant();
  const { catalogo } = rotaBarbearia.useLoaderData();
  const captcha = useRef<CaptchaRef>(null);
  const tt = termos(barbearia.segmento);
  const dias = useMemo(
    () => diasAPartirDe(hojeISO(barbearia.fuso), Math.min(14, (barbearia.antecedencia_max_dias ?? 60) + 1)),
    [barbearia.fuso, barbearia.antecedencia_max_dias],
  );
  const [dia, setDia] = useState(dias[0]!);
  const [barbeiro, setBarbeiro] = useState<string>("qualquer");
  const [itens, setItens] = useState<ItemPedido[]>([]);
  // "Agendar de novo" chega com ?servico=, e o serviço já vem marcado.
  useEffect(() => {
    const pedido = new URLSearchParams(window.location.search).get("servico");
    if (pedido && servicos.some((s) => s.id === pedido)) setItens((atual) => (atual.length ? atual : [{ servico_id: pedido, adicionais: [] }]));
  }, [servicos]);
  const servico = itens[0]?.servico_id ?? null;
  const [produto, setProduto] = useState<string | null>(null);
  const [hora, setHora] = useState<string | null>(null);
  const refServico = useRef<HTMLElement>(null);
  const refCombo = useRef<HTMLElement>(null);
  const refDia = useRef<HTMLElement>(null);
  const refHorarios = useRef<HTMLParagraphElement>(null);
  const refResumo = useRef<HTMLElement>(null);
  const irPara = (ref: { current: HTMLElement | null }, depois?: () => void) => {
    window.setTimeout(() => {
      const el = ref.current;
      if (!el) return;
      const reduzir = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({ behavior: reduzir ? "auto" : "smooth", block: "start" });
      el.classList.add("passo-destaque");
      window.setTimeout(() => el.classList.remove("passo-destaque"), 900);
      depois?.();
    }, 300);
  };
  const [nome, setNome] = useState("");
  const [zap, setZap] = useState("");
  const [anivPos, setAnivPos] = useState<{ dia: number; mes: number } | null>(null);
  const [anivSalvo, setAnivSalvo] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [fotoPulada, setFotoPulada] = useState(false);
  const [confirmado, setConfirmado] = useState<{
    dia: string;
    hora: string;
    token: string;
    total: number;
    barbeiro: string | null;
    precisaAniv: boolean;
  } | null>(null);

  const barbeirosDoServico = (id: string) =>
    barbeiroServicos.filter((v) => v.servico_id === id).map((v) => v.barbeiro_id);
  const servicoAtendido = (id: string) => {
    const ids = barbeirosDoServico(id);
    return barbeiro === "qualquer" ? ids.length > 0 : ids.includes(barbeiro);
  };
  const srvSemBarbeiro =
    itens.length > 0 &&
    !(barbeiro === "qualquer" ? barbeiros.some((b) => fazTodos(b.id, itens, barbeiroServicos)) : fazTodos(barbeiro, itens, barbeiroServicos));

  const {
    data: livresDoDia = [],
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ["horarios-publicos", barbearia.slug, itens, barbeiro, dia],
    enabled: !!servico && !srvSemBarbeiro,
    queryFn: async () => {
      const r = await buscarHorariosPublico({
        data: {
          slug: barbearia.slug,
          servico_id: servico!,
          itens,
          barbeiro_id: barbeiro === "qualquer" ? null : barbeiro,
          data: dia,
        },
      });
      return r.horarios.map((h) => h.horario);
    },
  });

  const livres = livresDoDia.length;
  const escolhido = resumoPedido(itens, servicos, barbeiroServicos, barbeiro === "qualquer" ? null : barbeiro);
  const srv = itens.length ? servicos.find((s) => s.id === servico) : undefined;
  const prd = produtos.find((p) => p.id === produto);
  const sugeridos = produtos.filter((p) => itens.some((i) => p.servicos_relacionados.includes(i.servico_id)));
  const [cupomDigitado, setCupomDigitado] = useState("");
  const [cupom, setCupom] = useState("");
  // Só uma prévia: quem calcula o valor cobrado é o banco, ao confirmar.
  const { data: previa } = useQuery({
    queryKey: ["previa-desconto", barbearia.slug, itens, barbeiro, dia, hora, cupom],
    enabled: !!srv && !!hora,
    staleTime: 60_000,
    queryFn: () => previaDesconto({ data: { slug: barbearia.slug, barbeiro_id: barbeiro === "qualquer" ? null : barbeiro, itens, data_hora: `${dia}T${hora}`, cupom } }),
  });
  const desconto = previa?.ok ? Number(previa.desconto ?? 0) : 0;
  const total = escolhido.preco - desconto + (prd ? Math.max(0, prd.preco - 10) : 0);

  const confirmar = async () => {
    if (!srv || !hora) return;
    if (!telefoneValido(zap)) { toast.error(ERRO_TELEFONE); return; }
    setEnviando(true);
    try {
      const token = (await captcha.current?.obterToken()) ?? "";
      const r = await agendarPublico({
        data: {
          slug: barbearia.slug,
          barbeiro_id: barbeiro === "qualquer" ? null : barbeiro,
          servico_id: srv.id,
          itens,
          ...(cupom && previa?.ok ? { cupom } : {}),
          produto_id: prd?.id ?? null,
          data_hora: `${dia}T${hora}`,
          cliente: nome.trim(),
          whatsapp: zap.trim(),
          captcha: token,
        },
      });
      if (!r.ok) {
        await refetch();
        setHora(null);
        toast.error(r.erro);
        return;
      }
      guardarTokenCliente(barbearia.slug, r.token ?? "");
      setConfirmado({ dia, hora, token: r.token ?? "", total: r.total ?? 0, barbeiro: r.barbeiro_id ?? null, precisaAniv: !!r.precisaAniversario && barbearia.aniversario_publico !== false && !anivLembrado(barbearia.slug) });
    } finally {
      setEnviando(false);
    }
  };

  if (confirmado) {
    const link =
      typeof window !== "undefined" ? `${window.location.origin}/agendamento/${confirmado.token}` : "";
    const prazo = prazoTexto(barbearia.prazo_cancelamento_min ?? 120);
    const quando = `${DIAS_SEMANA[diaDaSemana(confirmado.dia)]}, ${dataBR(confirmado.dia)} às ${confirmado.hora}`;
    const mensagem = `Meu horário na ${barbearia.nome}: ${quando} (${escolhido.nome}). Para cancelar ou remarcar (até ${prazo} antes): ${link}`;
    const tel = zap.replace(/\D/g, "");
    const zapCliente = tel.length >= 10 ? (tel.length <= 11 ? `55${tel}` : tel) : "";
    const prof = barbeiros.find((b) => b.id === confirmado.barbeiro);
    return (
      <div className="space-y-4">
      <ConfirmacaoAgendamento
        nome={nome} dia={confirmado.dia} hora={confirmado.hora} total={confirmado.total} link={link} prazo={prazo}
        mensagem={mensagem} zapCliente={zapCliente} fuso={barbearia.fuso ?? "America/Fortaleza"} slug={barbearia.slug} nomeLoja={barbearia.nome}
        zapLoja={barbearia.whatsapp} endereco={barbearia.localizacao_endereco || barbearia.endereco || null} placeId={barbearia.google_place_id ?? null}
        servico={srv ? { nome: escolhido.nome, duracao: escolhido.duracao } : null} profissionalRotulo={cap(tt.profissional)}
        profissional={prof ? { nome: prof.nome, foto: prof.foto } : null} produto={prd?.nome ?? null} temLoja={produtos.length > 0}
        mostrarAniv={confirmado.precisaAniv} pularAniv={() => { lembrarAniv(barbearia.slug, "depois"); setConfirmado({ ...confirmado, precisaAniv: false }); }} anivPos={anivPos} setAnivPos={setAnivPos} anivSalvo={anivSalvo}
        salvarAniv={async () => {
          if (!anivPos) return;
          const r = await salvarAniversarioPublico({ data: { token: confirmado.token, ...anivPos } }).catch(() => null);
          if (r?.ok) { setAnivSalvo(true); lembrarAniv(barbearia.slug, "salvo"); } else toast.error(r?.erro ?? "Não foi possível salvar agora.");
        }}
        novo={() => { setConfirmado(null); setHora(null); refetch(); }}
      />
      {confirmado.token && !fotoPulada && <div className="mx-auto max-w-lg"><FotoClientePublica token={confirmado.token} compacto onFechar={() => setFotoPulada(true)} /></div>}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <PromocoesPublicas />
      <section>
        <Titulo n={1} texto={`Escolha o ${tt.profissional}`} />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <button
            onClick={() => {
              setBarbeiro("qualquer");
              setHora(null);
              irPara(refServico);
            }}
            className={`rounded-2xl border p-4 text-left transition-colors ${
              barbeiro === "qualquer" ? "border-brand bg-brand-soft ring-1 ring-brand" : "border-border bg-card"
            }`}
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
              <Sparkles className="h-5 w-5" />
            </span>
            <p className="mt-2 text-sm font-medium">Qualquer disponível</p>
            <p className="text-xs text-muted-foreground">Mais horários</p>
          </button>
          {barbeiros.map((b) => (
            <button
              key={b.id}
              onClick={() => {
                setBarbeiro(b.id);
                setHora(null);
                irPara(refServico);
              }}
              className={`rounded-2xl border p-4 text-left transition-colors ${
                barbeiro === b.id ? "border-brand bg-brand-soft ring-1 ring-brand" : "border-border bg-card"
              }`}
            >
              {b.foto ? (
                <img
                  src={b.foto}
                  alt={b.nome}
                  loading="lazy"
                  width={48}
                  height={48}
                  className="h-12 w-12 rounded-full object-cover"
                />
              ) : (
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-muted text-sm font-semibold">
                  {b.nome.slice(0, 1)}
                </span>
              )}
              <p className="mt-2 truncate text-sm font-medium">{b.nome}</p>
              <p className="flex items-center gap-1 text-xs text-muted-foreground">
                <Star className="h-3 w-3 shrink-0 fill-brand text-brand" /> {Number(b.avaliacao).toFixed(1).replace(".", ",")}
                {b.especialidades[0] ? ` · ${b.especialidades[0]}` : ""}
              </p>
            </button>
          ))}
        </div>
      </section>

      <section ref={refServico} className="scroll-mt-20 rounded-2xl transition-shadow">
        <Titulo n={2} texto="Escolha o serviço" />
        {barbearia.fidelidade_ativa && <div className="mb-3"><SeloFidelidade /></div>}
        {servicos.length === 0 && (
          <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            Este estabelecimento ainda não cadastrou serviços.
          </p>
        )}
        <div className="space-y-3">
          {servicos.length > 1 && <p className="text-sm text-muted-foreground">Você pode escolher mais de um.</p>}
          <SelecaoServicos
            servicos={servicos}
            itens={itens}
            onChange={(novos) => {
              setItens(novos);
              setHora(null);
            }}
            indisponivel={(id) => (servicoAtendido(id) ? null : barbeiro === "qualquer" ? "sem profissional no momento" : "este profissional não faz")}
          />
          {itens.length > 0 && (
            <Button variant="brand" className="w-full" onClick={() => irPara(sugeridos.length > 0 ? refCombo : refDia)}>
              Escolher horário · {escolhido.duracao} min · {brl(escolhido.preco)}
            </Button>
          )}
          {(() => {
            const p = servico ? (catalogo.planos ?? []).find((pl) => pl.servicos.some((x) => x.servico_id === servico)) : null;
            return p ? (
              <Link to="/b/$slug/planos" params={{ slug: barbearia.slug }} className="block rounded-2xl border border-dashed border-brand bg-brand-soft ring-1 ring-brand p-3 text-sm">
                Economize com o plano <span className="font-semibold">{p.nome}</span> — {brl(Number(p.preco))}. Ver planos →
              </Link>
            ) : null;
          })()}
        </div>
      </section>

      {sugeridos.length > 0 && (
        <section ref={refCombo} className="scroll-mt-20 rounded-2xl transition-shadow">
          <Titulo n={3} texto="Leve também (combo com desconto)" />
          <div className="grid gap-3 sm:grid-cols-2">
            {sugeridos.map((p) => (
              <button
                key={p.id}
                onClick={() => { setProduto(produto === p.id ? null : p.id); irPara(refDia); }}
                className={`flex items-center gap-3 rounded-2xl border p-3 text-left transition-colors ${
                  produto === p.id ? "border-brand bg-brand-soft ring-1 ring-brand" : "border-border bg-card"
                }`}
              >
                {p.foto && (
                  <img
                    src={p.foto}
                    alt={p.nome}
                    loading="lazy"
                    width={64}
                    height={64}
                    className="h-16 w-16 rounded-xl object-cover"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{p.nome}</p>
                  <p className="truncate text-xs text-muted-foreground">{p.descricao}</p>
                  <p className="mt-1 text-sm">
                    <span className="font-semibold">{brl(Math.max(0, p.preco - 10))}</span>{" "}
                    <span className="text-xs text-muted-foreground line-through">
                      {brl(p.preco)}
                    </span>
                  </p>
                </div>
                <Badge className="bg-brand text-brand-foreground">-R$10</Badge>
              </button>
            ))}
          </div>
        </section>
      )}

      <section ref={refDia} className="scroll-mt-20 rounded-2xl transition-shadow">
        <Titulo n={sugeridos.length > 0 ? 4 : 3} texto="Escolha o dia e o horário" />
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2">
          {dias.map((d) => (
            <button
              key={d}
              onClick={() => {
                setDia(d);
                setHora(null);
                if (servico) irPara(refHorarios);
              }}
              className={`min-w-16 shrink-0 rounded-2xl border px-3 py-2.5 text-center transition-colors ${
                dia === d ? "border-brand bg-brand text-brand-foreground" : "border-border bg-card"
              }`}
            >
              <span className="block text-[11px] uppercase">
                {DIAS_SEMANA[diaDaSemana(d)]?.slice(0, 3)}
              </span>
              <span className="block font-display text-base font-semibold">{d.slice(8, 10)}</span>
            </button>
          ))}
        </div>
        <p ref={refHorarios} className="mb-3 mt-2 scroll-mt-24 text-sm text-muted-foreground">
          {dataBR(dia)}
          {servico && !srvSemBarbeiro ? ` · ${livres} horários livres` : ""}
        </p>
        {!servico ? (
          <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            Escolha um serviço para ver os horários livres.
          </p>
        ) : srvSemBarbeiro ? (
          <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            {barbeiro === "qualquer"
              ? "Nenhum profissional faz tudo o que você escolheu. Troque os serviços ou fale com o estabelecimento pelo WhatsApp."
              : "Este profissional não faz tudo o que você escolheu. Escolha \"Qualquer disponível\" ou outro profissional."}
          </p>
        ) : isFetching && livresDoDia.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">Buscando horários…</p>
        ) : livresDoDia.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            Nenhum horário livre neste dia. Escolha outra data.
            <br />
            {servico && <ListaEspera key={`${dia}-${servico}`} slug={barbearia.slug} servicoId={servico} barbeiroId={barbeiro === "qualquer" ? null : barbeiro} data={dia} siteKey={catalogo.captchaSiteKey} />}
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {livresDoDia.map((h) => (
              <button
                key={h}
                onClick={() => { setHora(h); irPara(refResumo, () => { if (!nome.trim()) document.getElementById("ag-nome")?.focus({ preventScroll: true }); }); }}
                className={`min-h-12 rounded-xl border px-2 text-sm font-semibold tabular-nums transition ${
                  hora === h ? "border-brand bg-brand text-brand-foreground" : "border-border bg-card"
                }`}
              >
                {h}
              </button>
            ))}
          </div>
        )}
      </section>

      <section ref={refResumo} className="scroll-mt-20 rounded-3xl border border-border bg-card p-6 transition-shadow shadow-[var(--shadow-soft)]">
        <h2 className="font-display text-lg font-semibold">Resumo</h2>
        <div className="mt-4 space-y-2 text-sm">
          <Linha k={itens.length > 1 ? "Serviços" : "Serviço"} v={srv ? `${escolhido.nome} · ${brl(escolhido.preco)}` : "Selecione"} />
          {srv && <Linha k="Duração" v={`${escolhido.duracao} min`} />}
          <Linha
            k={cap(tt.profissional)}
            v={
              barbeiro === "qualquer"
                ? "Qualquer disponível"
                : barbeiros.find((b) => b.id === barbeiro)?.nome ?? "—"
            }
          />
          <Linha k="Horário" v={hora ? `${dataBR(dia)} · ${hora}` : "Selecione"} />
          {prd && <Linha k="Produto" v={`${prd.nome} · ${brl(Math.max(0, prd.preco - 10))}`} />}
          {desconto > 0 && <Linha k={previa?.ok && previa.nome ? previa.nome : "Desconto"} v={`- ${brl(desconto)}`} />}
          <div className="flex justify-between border-t border-border pt-3 font-display text-lg font-bold">
            <span>Total</span>
            <span>{brl(total)}</span>
          </div>
        </div>
        <div className="mt-4 flex gap-2">
          <Input aria-label="Cupom de desconto" placeholder="Cupom (se tiver)" maxLength={20} className="min-h-11 uppercase placeholder:normal-case" value={cupomDigitado} onChange={(e) => { setCupomDigitado(e.target.value); if (!e.target.value.trim()) setCupom(""); }} />
          <Button type="button" variant="outline" className="min-h-11 rounded-full" disabled={!cupomDigitado.trim() || !hora} onClick={() => setCupom(cupomDigitado.trim().toUpperCase())}>Aplicar</Button>
        </div>
        {cupom && previa && !previa.ok && <p role="alert" className="mt-1.5 text-xs text-destructive">{previa.erro}</p>}
        {cupom && previa?.ok && previa.nome !== `Cupom ${cupom}` && <p className="mt-1.5 text-xs text-muted-foreground">A promoção em vigor já dá um desconto igual ou maior; o cupom não será usado.</p>}
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="ag-nome">Seu nome</Label>
            <Input
              id="ag-nome"
              autoComplete="name"
              className="min-h-11"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="João Pedro"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ag-zap">WhatsApp</Label>
            <Input
              id="ag-zap"
              autoComplete="tel"
              className="min-h-11"
              inputMode="tel"
              value={zap}
              onChange={(e) => setZap(e.target.value)}
              placeholder="(85) 99999-0000"
            />
          </div>
        </div>
        <Button
          className="mt-5 w-full"
          variant="brand"
          size="lg"
          disabled={!srv || !hora || !nome.trim() || srvSemBarbeiro || enviando}
          onClick={confirmar}
        >
          {enviando ? "Confirmando…" : "Confirmar agendamento"}
        </Button>
        <p className="mt-2 text-center text-xs text-muted-foreground">
          Sem cadastro. Ao confirmar, você concorda com os{" "}
          <Link to="/termos" className="underline">Termos de Uso</Link> e a{" "}
          <Link to="/privacidade" className="underline">Política de Privacidade</Link>.
        </p>
        <CaptchaInvisivel ref={captcha} siteKey={catalogo.captchaSiteKey} />
      </section>
      <FaixaVantagens planos={catalogo.planos ?? []} barbearia={barbearia} />
    </div>
  );
}

function Titulo({ n, texto }: { n: number; texto: string }) {
  return (
    <h2 className="mb-3 flex items-center gap-2 font-display text-lg font-semibold">
      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand text-xs text-brand-foreground">
        {n}
      </span>
      {texto}
    </h2>
  );
}

function Linha({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-muted-foreground">{k}</span>
      <span className="text-right font-medium">{v}</span>
    </div>
  );
}
