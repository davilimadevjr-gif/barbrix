import { createFileRoute, getRouteApi, Link } from "@tanstack/react-router";
import { ERRO_TELEFONE, telefoneValido } from "@/lib/telefone";
import { useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Cake, Check, CheckCircle2, Clock, Copy, MessageCircle, Sparkles, Star } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { agendarPublico, buscarHorariosPublico, salvarAniversarioPublico } from "@/lib/publico.functions";
import { CampoAniversario } from "@/components/campo-aniversario";
import { aniversarioValido } from "@/lib/aniversario";
import { CaptchaInvisivel, type CaptchaRef } from "@/components/captcha-invisivel";
import { brl, dataBR, DIAS_SEMANA, diaDaSemana, diasAPartirDe, hojeISO, prazoTexto } from "@/lib/tipos";
import { cap, termos } from "@/lib/segmentos";
import { useTenant } from "@/lib/tenant";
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
  const [servico, setServico] = useState<string | null>(null);
  const [produto, setProduto] = useState<string | null>(null);
  const [hora, setHora] = useState<string | null>(null);
  const [nome, setNome] = useState("");
  const [zap, setZap] = useState("");
  const [aniv, setAniv] = useState<{ dia: number; mes: number } | null>(null);
  const [anivPos, setAnivPos] = useState<{ dia: number; mes: number } | null>(null);
  const [anivSalvo, setAnivSalvo] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [confirmado, setConfirmado] = useState<{
    dia: string;
    hora: string;
    token: string;
    total: number;
    barbeiro: string | null;
  } | null>(null);

  const barbeirosDoServico = (id: string) =>
    barbeiroServicos.filter((v) => v.servico_id === id).map((v) => v.barbeiro_id);
  const servicoAtendido = (id: string) => {
    const ids = barbeirosDoServico(id);
    return barbeiro === "qualquer" ? ids.length > 0 : ids.includes(barbeiro);
  };
  const srvSemBarbeiro = !!servico && !servicoAtendido(servico);

  const {
    data: livresDoDia = [],
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ["horarios-publicos", barbearia.slug, servico, barbeiro, dia],
    enabled: !!servico && !srvSemBarbeiro,
    queryFn: async () => {
      const r = await buscarHorariosPublico({
        data: {
          slug: barbearia.slug,
          servico_id: servico!,
          barbeiro_id: barbeiro === "qualquer" ? null : barbeiro,
          data: dia,
        },
      });
      return r.horarios.map((h) => h.horario);
    },
  });

  const livres = livresDoDia.length;
  const srv = servicos.find((s) => s.id === servico);
  const prd = produtos.find((p) => p.id === produto);
  const sugeridos = servico
    ? produtos.filter((p) => p.servicos_relacionados.includes(servico))
    : [];
  const total = (srv?.preco ?? 0) + (prd ? Math.max(0, prd.preco - 10) : 0);

  const confirmar = async () => {
    if (!srv || !hora) return;
    if (!telefoneValido(zap)) { toast.error(ERRO_TELEFONE); return; }
    if (aniv && !aniversarioValido(aniv.dia, aniv.mes)) { toast.error("Confira o dia e o mês do aniversário."); return; }
    setEnviando(true);
    try {
      const token = (await captcha.current?.obterToken()) ?? "";
      const r = await agendarPublico({
        data: {
          slug: barbearia.slug,
          barbeiro_id: barbeiro === "qualquer" ? null : barbeiro,
          servico_id: srv.id,
          produto_id: prd?.id ?? null,
          data_hora: `${dia}T${hora}`,
          cliente: nome.trim(),
          whatsapp: zap.trim(),
          captcha: token,
          aniversario: aniv && aniversarioValido(aniv.dia, aniv.mes) ? aniv : null,
        },
      });
      if (!r.ok) {
        await refetch();
        setHora(null);
        toast.error(r.erro);
        return;
      }
      setConfirmado({ dia, hora, token: r.token ?? "", total: r.total ?? 0, barbeiro: r.barbeiro_id ?? null });
    } finally {
      setEnviando(false);
    }
  };

  if (confirmado) {
    const link =
      typeof window !== "undefined" ? `${window.location.origin}/agendamento/${confirmado.token}` : "";
    const prazo = prazoTexto(barbearia.prazo_cancelamento_min ?? 120);
    const quando = `${DIAS_SEMANA[diaDaSemana(confirmado.dia)]}, ${dataBR(confirmado.dia)} às ${confirmado.hora}`;
    const mensagem = `Meu horário na ${barbearia.nome}: ${quando} (${srv?.nome ?? ""}). Para cancelar ou remarcar (até ${prazo} antes): ${link}`;
    const tel = zap.replace(/\D/g, "");
    const zapCliente = tel.length >= 10 ? (tel.length <= 11 ? `55${tel}` : tel) : "";
    return (
      <div className="rounded-3xl border border-border bg-card p-8 text-center shadow-[var(--shadow-soft)]">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-soft">
          <CheckCircle2 className="h-7 w-7" />
        </span>
        <h2 className="mt-5 font-display text-2xl font-bold">Horário reservado!</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {nome}, te esperamos {quando}.
        </p>
        <div className="mt-6 space-y-2 rounded-2xl bg-muted p-5 text-left text-sm">
          <Linha k="Serviço" v={srv?.nome ?? "—"} />
          <Linha
            k={cap(tt.profissional)}
            v={barbeiros.find((b) => b.id === confirmado.barbeiro)?.nome ?? "A definir"}
          />
          <Linha k="Horário" v={`${dataBR(confirmado.dia)} · ${confirmado.hora}`} />
          {prd && <Linha k="Produto" v={prd.nome} />}
          <Linha k="Total" v={brl(confirmado.total)} />
        </div>
        <div className="mt-5 rounded-2xl border border-brand bg-brand-soft p-5 text-left text-sm">
          <p className="font-medium">Seu link para cancelar ou remarcar</p>
          <p className="mt-1 text-muted-foreground">
            Você pode cancelar ou remarcar até {prazo} antes do horário. O link para de funcionar no
            horário do atendimento.
          </p>
          <p className="mt-3 break-all rounded-xl bg-card p-3 font-mono text-xs">{link}</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <Button
              variant="outline"
              className="min-h-11 rounded-full"
              onClick={async () => {
                await navigator.clipboard.writeText(link).catch(() => {});
                toast.success("Link copiado");
              }}
            >
              <Copy className="mr-1.5 h-4 w-4" /> Copiar link
            </Button>
            <Button asChild className="min-h-11 rounded-full">
              <a
                href={`https://wa.me/${zapCliente}?text=${encodeURIComponent(mensagem)}`}
                target="_blank"
                rel="noreferrer"
              >
                <MessageCircle className="mr-1.5 h-4 w-4" /> Enviar no meu WhatsApp
              </a>
            </Button>
          </div>
        </div>
        {!aniv && (
          <div className="mt-5 rounded-2xl border border-border p-5 text-left text-sm">
            <p className="flex items-center gap-2 font-medium"><Cake className="h-4 w-4 text-brand" /> Quer receber um presente no seu aniversário?</p>
            {anivSalvo ? <p className="mt-2 text-muted-foreground">Anotado! Vamos lembrar de você no seu dia.</p> : <>
              <p className="mt-1 text-muted-foreground">Só dia e mês. Você também pode enviar ANIVERSÁRIO 15/03 no nosso WhatsApp.</p>
              <div className="mt-3"><CampoAniversario id="aniv-pos" valor={anivPos} onChange={setAnivPos} /></div>
              <Button className="mt-3 min-h-11 w-full rounded-full" disabled={!anivPos || !aniversarioValido(anivPos.dia, anivPos.mes)} onClick={async () => {
                if (!anivPos) return;
                const r = await salvarAniversarioPublico({ data: { token: confirmado.token, ...anivPos } }).catch(() => null);
                if (r?.ok) setAnivSalvo(true); else toast.error(r?.erro ?? "Não foi possível salvar agora.");
              }}>Salvar aniversário</Button>
            </>}
          </div>
        )}
        <Button
          variant="outline"
          className="mt-6 min-h-11 rounded-full"
          onClick={() => {
            setConfirmado(null);
            setHora(null);
            refetch();
          }}
        >
          Novo agendamento
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <section>
        <Titulo n={1} texto={`Escolha o ${tt.profissional}`} />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <button
            onClick={() => {
              setBarbeiro("qualquer");
              setHora(null);
            }}
            className={`rounded-2xl border p-4 text-left transition-colors ${
              barbeiro === "qualquer" ? "border-brand bg-brand-soft" : "border-border bg-card"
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
              }}
              className={`rounded-2xl border p-4 text-left transition-colors ${
                barbeiro === b.id ? "border-brand bg-brand-soft" : "border-border bg-card"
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
                <Star className="h-3 w-3 fill-brand text-brand" /> {b.avaliacao}
                {b.especialidades[0] ? ` · ${b.especialidades[0]}` : ""}
              </p>
            </button>
          ))}
        </div>
      </section>

      <section>
        <Titulo n={2} texto="Escolha o serviço" />
        {barbearia.fidelidade_ativa && <div className="mb-3"><SeloFidelidade /></div>}
        {servicos.length === 0 && (
          <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            Este estabelecimento ainda não cadastrou serviços.
          </p>
        )}
        <div className="space-y-3">
          {servicos.map((s) => (
            <button
              key={s.id}
              onClick={() => {
                setServico(s.id);
                setHora(null);
              }}
              className={`flex w-full items-center gap-4 rounded-2xl border p-4 text-left transition-colors ${
                servico === s.id ? "border-brand bg-brand-soft" : "border-border bg-card"
              } ${servicoAtendido(s.id) ? "" : "opacity-60"}`}
            >
              <div className="min-w-0 flex-1">
                <p className="font-medium">{s.nome}</p>
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Clock className="h-3 w-3" /> {s.duracao} min · {s.categoria}
                  {!servicoAtendido(s.id) &&
                    (barbeiro === "qualquer" ? " · sem profissional no momento" : " · este profissional não faz")}
                </p>
              </div>
              <span className="font-display font-semibold">{brl(s.preco)}</span>
              {servico === s.id && <Check className="h-4 w-4" />}
            </button>
          ))}
          {(() => {
            const p = servico ? (catalogo.planos ?? []).find((pl) => pl.servicos.some((x) => x.servico_id === servico)) : null;
            return p ? (
              <Link to="/b/$slug/planos" params={{ slug: barbearia.slug }} className="block rounded-2xl border border-dashed border-brand bg-brand-soft p-3 text-sm">
                Economize com o plano <span className="font-semibold">{p.nome}</span> — {brl(Number(p.preco))}. Ver planos →
              </Link>
            ) : null;
          })()}
        </div>
      </section>

      {sugeridos.length > 0 && (
        <section>
          <Titulo n={3} texto="Leve também (combo com desconto)" />
          <div className="grid gap-3 sm:grid-cols-2">
            {sugeridos.map((p) => (
              <button
                key={p.id}
                onClick={() => setProduto(produto === p.id ? null : p.id)}
                className={`flex items-center gap-3 rounded-2xl border p-3 text-left transition-colors ${
                  produto === p.id ? "border-brand bg-brand-soft" : "border-border bg-card"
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

      <section>
        <Titulo n={sugeridos.length > 0 ? 4 : 3} texto="Escolha o dia e o horário" />
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2">
          {dias.map((d) => (
            <button
              key={d}
              onClick={() => {
                setDia(d);
                setHora(null);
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
        <p className="mb-3 mt-2 text-sm text-muted-foreground">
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
              ? "Este serviço está sem profissional disponível no momento. Escolha outro serviço ou fale com o estabelecimento pelo WhatsApp."
              : "Este profissional não faz este serviço. Escolha \"Qualquer disponível\" ou outro profissional."}
          </p>
        ) : isFetching && livresDoDia.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">Buscando horários…</p>
        ) : livresDoDia.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            Nenhum horário livre neste dia. Escolha outra data.
          </p>
        ) : (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {livresDoDia.map((h) => (
              <button
                key={h}
                onClick={() => setHora(h)}
                className={`min-h-11 rounded-xl border px-2 py-2.5 text-sm transition-colors ${
                  hora === h ? "border-brand bg-brand text-brand-foreground" : "border-border bg-card"
                }`}
              >
                {h}
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-3xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
        <h2 className="font-display text-lg font-semibold">Resumo</h2>
        <div className="mt-4 space-y-2 text-sm">
          <Linha k="Serviço" v={srv ? `${srv.nome} · ${brl(srv.preco)}` : "Selecione"} />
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
          <div className="flex justify-between border-t border-border pt-3 font-display text-lg font-bold">
            <span>Total</span>
            <span>{brl(total)}</span>
          </div>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Seu nome</Label>
            <Input
              className="min-h-11"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="João Pedro"
            />
          </div>
          <div className="space-y-1.5">
            <Label>WhatsApp</Label>
            <Input
              className="min-h-11"
              inputMode="tel"
              value={zap}
              onChange={(e) => setZap(e.target.value)}
              placeholder="(85) 99999-0000"
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="aniv-dia" className="flex items-center gap-1.5"><Cake className="h-4 w-4 text-brand" /> Seu aniversário <span className="font-normal text-muted-foreground">(opcional · ganhe um mimo no seu dia)</span></Label>
            <CampoAniversario valor={aniv} onChange={setAniv} />
          </div>
        </div>
        <Button
          className="mt-5 min-h-12 w-full rounded-full"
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
