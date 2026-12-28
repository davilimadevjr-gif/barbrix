import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarClock, CheckCircle2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/painel/form-dialog";
import {
  buscarHorariosPublico,
  cancelarPorToken,
  detalhesPorToken,
  remarcarPorToken,
} from "@/lib/publico.functions";
import { brl, dataBR, DIAS_SEMANA, diaDaSemana, diasAPartirDe, hojeISO, prazoTexto } from "@/lib/tipos";

export const Route = createFileRoute("/agendamento/$token")({
  loader: ({ params }) => detalhesPorToken({ data: { token: params.token } }),
  head: () => ({
    meta: [
      { title: "Meu agendamento — Marrqá" },
      { name: "description", content: "Veja, cancele ou remarque seu horário no estabelecimento." },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "Meu agendamento — Marrqá" },
      { property: "og:description", content: "Veja, cancele ou remarque seu horário." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  errorComponent: () => (
    <Moldura>
      <p className="text-sm text-muted-foreground">Não conseguimos abrir este link agora. Tente novamente.</p>
    </Moldura>
  ),
  component: PaginaAgendamento,
});

const STATUS: Record<string, string> = {
  pendente: "Aguardando confirmação",
  confirmado: "Confirmado",
  concluido: "Concluído",
  cancelado: "Cancelado",
  falta: "Não compareceu",
};

function Moldura({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-canvas px-4 py-10 font-sans text-foreground">
      <div className="mx-auto max-w-lg rounded-3xl border border-border bg-card p-6 shadow-[var(--shadow-soft)] sm:p-8">
        {children}
      </div>
    </div>
  );
}

function PaginaAgendamento() {
  const d = Route.useLoaderData();
  const { token } = Route.useParams();
  const router = useRouter();
  const navigate = useNavigate();
  const [cancelar, setCancelar] = useState(false);
  const [remarcando, setRemarcando] = useState(false);
  const [enviando, setEnviando] = useState(false);

  if (!d.ok) {
    return (
      <Moldura>
        <XCircle className="h-8 w-8 text-muted-foreground" />
        <h1 className="mt-4 font-display text-xl font-bold">Link indisponível</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {d.erro} Se precisar mudar algo, fale com a barbearia pelo WhatsApp.
        </p>
      </Moldura>
    );
  }

  const [data = "", hora = ""] = d.data_hora.split("T");
  const prazo = prazoTexto(d.barbearia.prazo_cancelamento_min);
  const ativo = d.status === "pendente" || d.status === "confirmado";

  return (
    <Moldura>
      <div style={{ ["--brand" as string]: d.barbearia.cor_destaque }}>
        <p className="text-sm text-muted-foreground">{d.barbearia.nome}</p>
        <h1 className="mt-1 font-display text-2xl font-bold">Seu agendamento</h1>
        <div className="mt-5 space-y-2 rounded-2xl bg-muted p-5 text-sm">
          <Linha k="Cliente" v={d.cliente} />
          <Linha k="Serviço" v={d.servico.nome ?? "—"} />
          <Linha k="Profissional" v={d.barbeiro.nome ?? "A definir"} />
          <Linha k="Quando" v={`${DIAS_SEMANA[diaDaSemana(data)]}, ${dataBR(data)} às ${hora}`} />
          <Linha k="Total" v={brl(Number(d.total))} />
          <Linha k="Situação" v={STATUS[d.status] ?? d.status} />
        </div>

        {ativo && d.pode_alterar && !remarcando && (
          <>
            <p className="mt-5 text-sm text-muted-foreground">
              Você pode cancelar ou remarcar até {prazo} antes do horário.
            </p>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <Button className="min-h-11 rounded-full" onClick={() => setRemarcando(true)}>
                <CalendarClock className="mr-1.5 h-4 w-4" /> Remarcar
              </Button>
              <Button variant="outline" className="min-h-11 rounded-full" onClick={() => setCancelar(true)}>
                Cancelar horário
              </Button>
            </div>
          </>
        )}
        {ativo && !d.pode_alterar && (
          <p className="mt-5 rounded-2xl border border-dashed border-border p-4 text-sm text-muted-foreground">
            {d.motivo}
          </p>
        )}
        {d.status === "cancelado" && (
          <div className="mt-5 text-sm text-muted-foreground">
            Este horário foi cancelado.{" "}
            <Link to="/b/$slug" params={{ slug: d.barbearia.slug }} className="underline">
              Agendar outro
            </Link>
          </div>
        )}

        {remarcando && d.servico.id && (
          <Remarcar
            slug={d.barbearia.slug}
            fuso={d.barbearia.fuso}
            maxDias={d.barbearia.antecedencia_max_dias}
            servicoId={d.servico.id}
            agendamentoId={d.id}
            barbeiroId={d.barbeiro.id}
            enviando={enviando}
            onCancelar={() => setRemarcando(false)}
            onEscolher={async (dataHora) => {
              setEnviando(true);
              try {
                const r = await remarcarPorToken({ data: { id: d.id, token, data_hora: dataHora } });
                if (!r.ok) {
                  toast.error(r.erro);
                  return;
                }
                toast.success("Horário remarcado. Guarde o novo link.");
                setRemarcando(false);
                await navigate({ to: "/agendamento/$token", params: { token: r.token ?? "" } });
              } finally {
                setEnviando(false);
              }
            }}
          />
        )}

        <ConfirmDialog
          open={cancelar}
          onOpenChange={setCancelar}
          titulo="Cancelar este horário?"
          descricao="O horário fica livre para outra pessoa."
          onConfirm={async () => {
            setCancelar(false);
            const r = await cancelarPorToken({ data: { id: d.id, token } });
            if (!r.ok) {
              toast.error(r.erro);
              return;
            }
            toast.success("Horário cancelado");
            await router.invalidate();
          }}
        />
      </div>
    </Moldura>
  );
}

function Remarcar({
  slug,
  fuso,
  maxDias,
  servicoId,
  agendamentoId,
  barbeiroId,
  enviando,
  onCancelar,
  onEscolher,
}: {
  slug: string;
  fuso: string;
  maxDias: number;
  servicoId: string;
  agendamentoId: string;
  barbeiroId: string | null;
  enviando: boolean;
  onCancelar: () => void;
  onEscolher: (dataHora: string) => void;
}) {
  const dias = useMemo(() => diasAPartirDe(hojeISO(fuso), Math.min(14, maxDias + 1)), [fuso, maxDias]);
  const [dia, setDia] = useState(dias[0]!);
  const { data: horas = [], isFetching } = useQuery({
    queryKey: ["remarcar", slug, servicoId, barbeiroId, dia, agendamentoId],
    queryFn: async () =>
      (await buscarHorariosPublico({ data: { slug, servico_id: servicoId, barbeiro_id: barbeiroId, data: dia, agendamento: agendamentoId } }))
        .horarios.map((h) => h.horario),
  });
  return (
    <div className="mt-6">
      <h2 className="font-display text-lg font-semibold">Escolha o novo horário</h2>
      <div className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-2">
        {dias.map((x) => (
          <button
            key={x}
            onClick={() => setDia(x)}
            className={`min-w-16 shrink-0 rounded-2xl border px-3 py-2.5 text-center ${
              dia === x ? "border-brand bg-brand text-brand-foreground" : "border-border bg-card"
            }`}
          >
            <span className="block text-[11px] uppercase">{DIAS_SEMANA[diaDaSemana(x)]?.slice(0, 3)}</span>
            <span className="block font-display text-base font-semibold">{x.slice(8, 10)}</span>
          </button>
        ))}
      </div>
      {isFetching && horas.length === 0 ? (
        <p className="p-4 text-center text-sm text-muted-foreground">Buscando horários…</p>
      ) : horas.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
          Nenhum horário livre neste dia.
        </p>
      ) : (
        <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
          {horas.map((h) => (
            <button
              key={h}
              disabled={enviando}
              onClick={() => onEscolher(`${dia}T${h}`)}
              className="min-h-11 rounded-xl border border-border bg-card text-sm hover:border-brand"
            >
              {h}
            </button>
          ))}
        </div>
      )}
      <Button variant="ghost" className="mt-4 rounded-full" onClick={onCancelar}>
        Voltar
      </Button>
      <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
        <CheckCircle2 className="h-3.5 w-3.5" /> Ao remarcar, você recebe um link novo; o antigo deixa de valer.
      </p>
    </div>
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
