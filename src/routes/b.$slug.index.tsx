import { createFileRoute, getRouteApi, Link } from "@tanstack/react-router";
import { useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, CheckCircle2, Clock, Sparkles, Star } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { agendarPublico } from "@/lib/publico.functions";
import { CaptchaInvisivel, type CaptchaRef } from "@/components/captcha-invisivel";
import { brl, dataBR, DIAS_SEMANA, hojeISO } from "@/lib/tipos";
import { proximosDias, slotsDoDia, diaDaSemana } from "@/lib/agenda";
import { useTenant } from "@/lib/tenant";

const rotaBarbearia = getRouteApi("/b/$slug");

export const Route = createFileRoute("/b/$slug/")({
  head: ({ params }) => ({
    meta: [
      { title: `Agendar horário — ${params.slug}` },
      {
        name: "description",
        content:
          "Escolha seu barbeiro, o serviço e o horário. Leve também os produtos que o barbeiro usa.",
      },
      { property: "og:title", content: "Agende seu horário" },
      {
        property: "og:description",
        content: "Escolha barbeiro, serviço e horário em menos de um minuto.",
      },
    ],
  }),
  component: Agendar,
});

function Agendar() {
  const { barbearia, barbeiros, servicos, produtos, horarios, bloqueios } = useTenant();
  const { catalogo } = rotaBarbearia.useLoaderData();
  const captcha = useRef<CaptchaRef>(null);
  const dias = useMemo(() => proximosDias(14, hojeISO(barbearia.fuso)), [barbearia.fuso]);
  const [dia, setDia] = useState(dias[0]!);
  const [barbeiro, setBarbeiro] = useState<string>("qualquer");
  const [servico, setServico] = useState<string | null>(null);
  const [produto, setProduto] = useState<string | null>(null);
  const [hora, setHora] = useState<string | null>(null);
  const [nome, setNome] = useState("");
  const [zap, setZap] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [confirmado, setConfirmado] = useState<{ dia: string; hora: string } | null>(null);

  const { data: ocupados = [], refetch } = useQuery({
    queryKey: ["ocupados", barbearia.id, dia],
    queryFn: async () => {
      const { data } = await supabase.rpc("horarios_ocupados", {
        _barbearia_id: barbearia.id,
        _data: dia,
      });
      return (data ?? []) as string[];
    },
  });

  const slots = useMemo(
    () =>
      slotsDoDia({
        dataISO: dia,
        horarios,
        bloqueios,
        fuso: barbearia.fuso,
        agendamentos: ocupados.map((h) => ({
          data_hora: `${dia}T${h}`,
          status: "confirmado",
        })) as never,
      }),
    [dia, horarios, bloqueios, ocupados, barbearia.fuso],
  );

  const livres = slots.filter((s) => !s.ocupado && !s.bloqueado && !s.passado).length;
  const srv = servicos.find((s) => s.id === servico);
  const prd = produtos.find((p) => p.id === produto);
  const sugeridos = servico
    ? produtos.filter((p) => p.servicos_relacionados.includes(servico))
    : [];
  const total = (srv?.preco ?? 0) + (prd ? Math.max(0, prd.preco - 10) : 0);

  const confirmar = async () => {
    if (!srv || !hora) return;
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
        },
      });
      if (!r.ok) {
        await refetch();
        setHora(null);
        toast.error(r.erro);
        return;
      }
      setConfirmado({ dia, hora });
    } finally {
      setEnviando(false);
    }
  };

  if (confirmado) {
    return (
      <div className="rounded-3xl border border-border bg-card p-8 text-center shadow-[var(--shadow-soft)]">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-soft">
          <CheckCircle2 className="h-7 w-7" />
        </span>
        <h2 className="mt-5 font-display text-2xl font-bold">Horário confirmado!</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {nome}, te esperamos {DIAS_SEMANA[diaDaSemana(confirmado.dia)]}, {dataBR(confirmado.dia)}{" "}
          às {confirmado.hora}.
        </p>
        <div className="mt-6 space-y-2 rounded-2xl bg-muted p-5 text-left text-sm">
          <Linha k="Serviço" v={srv?.nome ?? "—"} />
          <Linha
            k="Barbeiro"
            v={
              barbeiro === "qualquer"
                ? "Qualquer disponível"
                : barbeiros.find((b) => b.id === barbeiro)?.nome ?? "—"
            }
          />
          <Linha k="Horário" v={`${dataBR(confirmado.dia)} · ${confirmado.hora}`} />
          {prd && <Linha k="Produto" v={prd.nome} />}
          <Linha k="Total" v={brl(total)} />
        </div>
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
        <Titulo n={1} texto="Escolha o barbeiro" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <button
            onClick={() => setBarbeiro("qualquer")}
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
              onClick={() => setBarbeiro(b.id)}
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
        {servicos.length === 0 && (
          <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            Esta barbearia ainda não cadastrou serviços.
          </p>
        )}
        <div className="space-y-3">
          {servicos.map((s) => (
            <button
              key={s.id}
              onClick={() => setServico(s.id)}
              className={`flex w-full items-center gap-4 rounded-2xl border p-4 text-left transition-colors ${
                servico === s.id ? "border-brand bg-brand-soft" : "border-border bg-card"
              }`}
            >
              <div className="min-w-0 flex-1">
                <p className="font-medium">{s.nome}</p>
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Clock className="h-3 w-3" /> {s.duracao} min · {s.categoria}
                </p>
              </div>
              <span className="font-display font-semibold">{brl(s.preco)}</span>
              {servico === s.id && <Check className="h-4 w-4" />}
            </button>
          ))}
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
          {dataBR(dia)} · {livres} horários livres
        </p>
        {slots.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            Sem atendimento neste dia. Escolha outra data.
          </p>
        ) : (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {slots.map((s) => {
              const indisponivel = s.ocupado || s.bloqueado || s.passado;
              return (
                <button
                  key={s.hora}
                  disabled={indisponivel}
                  onClick={() => setHora(s.hora)}
                  className={`min-h-11 rounded-xl border px-2 py-2.5 text-sm transition-colors ${
                    hora === s.hora
                      ? "border-brand bg-brand text-brand-foreground"
                      : indisponivel
                        ? "cursor-not-allowed border-border bg-muted text-muted-foreground line-through opacity-60"
                        : "border-border bg-card"
                  }`}
                >
                  {s.hora}
                  <span className="block text-[10px]">
                    {s.ocupado ? "reservado" : s.bloqueado ? "fechado" : s.passado ? "—" : "livre"}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <section className="rounded-3xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
        <h2 className="font-display text-lg font-semibold">Resumo</h2>
        <div className="mt-4 space-y-2 text-sm">
          <Linha k="Serviço" v={srv ? `${srv.nome} · ${brl(srv.preco)}` : "Selecione"} />
          <Linha
            k="Barbeiro"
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
        </div>
        <Button
          className="mt-5 min-h-12 w-full rounded-full"
          size="lg"
          disabled={!srv || !hora || !nome.trim() || enviando}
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
