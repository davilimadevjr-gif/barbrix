import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarDays, ExternalLink, Package, TrendingUp, Users } from "lucide-react";
import { PageHeader } from "@/components/painel/page-header";
import { StatusBadge } from "@/components/painel/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { agoraNoFuso, brl, DIAS_SEMANA, diaDaSemana } from "@/lib/tipos";
import { useGradeDia } from "@/lib/agenda-painel";
import { useTenant } from "@/lib/tenant";
import { CartaoAniversariantes } from "@/components/painel/aniversariantes";

export const Route = createFileRoute("/painel/")({
  head: () => ({
    meta: [
      { title: "Dashboard do estabelecimento — Marrqá" },
      {
        name: "description",
        content: "Resumo do dia: agendamentos, faturamento estimado e produtos vendidos.",
      },
      { property: "og:title", content: "Dashboard do estabelecimento — Marrqá" },
      { property: "og:description", content: "Resumo do dia do seu negócio." },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const { agendamentos, servicos, barbeiros, produtos, barbearia } = useTenant();
  const { dataISO: hoje, minutos } = agoraNoFuso(barbearia.fuso);
  const agora = `${hoje}T${String(Math.floor(minutos / 60)).padStart(2, "0")}:${String(minutos % 60).padStart(2, "0")}`;
  const doDia = agendamentos.filter((a) => a.data_hora.slice(0, 10) === hoje);
  const ativos = doDia.filter((a) => a.status !== "cancelado");
  const faturamento = ativos.reduce((s, a) => s + a.total, 0);
  const comProduto = ativos.filter((a) => a.produto_id).length;
  const { data: grade = [] } = useGradeDia(barbearia.id, hoje, null);
  const ocupacao = grade.length
    ? Math.round((grade.filter((c) => !c.livre).length / grade.length) * 100)
    : 0;
  const proximos = doDia
    .filter((a) => (a.status === "confirmado" || a.status === "pendente") && a.data_hora >= agora)
    .sort((a, b) => a.data_hora.localeCompare(b.data_hora))
    .slice(0, 5);
  const estoqueBaixo = [...produtos].sort((a, b) => a.estoque - b.estoque).slice(0, 4);

  const cards = [
    { label: "Agendamentos hoje", valor: String(ativos.length), icon: CalendarDays },
    { label: "Previsto para hoje", valor: brl(faturamento), icon: TrendingUp },
    { label: "Produtos vendidos", valor: String(comProduto), icon: Package },
    { label: "Profissionais ativos", valor: String(barbeiros.length), icon: Users },
  ];

  return (
    <>
      <PageHeader
        titulo={barbearia.nome}
        sub={`${DIAS_SEMANA[diaDaSemana(hoje)]}, ${hoje.slice(8)}/${hoje.slice(5, 7)}`}
        acao={
          <div className="flex gap-2">
            <Button asChild variant="outline">
              <Link to="/b/$slug" params={{ slug: barbearia.slug }}><ExternalLink /> Minha página</Link>
            </Button>
            <Button asChild>
              <Link to="/painel/agenda"><CalendarDays /> Agenda</Link>
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
        {cards.map((c) => (
          <div
            key={c.label}
            className="rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-soft)] md:p-5"
          >
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand-soft"><c.icon className="h-[18px] w-[18px]" /></span>
            <p className="mt-3 font-display text-xl font-bold tabular-nums md:text-2xl">{c.valor}</p>
            <p className="mt-0.5 text-[13px] text-muted-foreground">{c.label}</p>
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-3">
        <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] lg:col-span-2">
          <h2 className="font-display text-lg font-semibold">Próximos horários</h2>
          {proximos.length === 0 && (
            <p className="mt-3 text-sm text-muted-foreground">
              Nenhum horário marcado para o resto do dia.
            </p>
          )}
          <ul className="mt-4 divide-y divide-border">
            {proximos.map((a) => {
              const s = servicos.find((x) => x.id === a.servico_id);
              const b = barbeiros.find((x) => x.id === a.barbeiro_id);
              return (
                <li key={a.id} className="flex items-center gap-3 py-3">
                  <span className="w-12 shrink-0 font-display font-semibold tabular-nums">
                    {a.data_hora.slice(11)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{a.cliente}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {a.resumo || s?.nome} · {b?.nome}
                    </p>
                  </div>
                  <StatusBadge status={a.status} />
                  <span className="hidden w-20 text-right text-sm sm:block">{brl(a.total)}</span>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="space-y-5">
          <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]">
            <h2 className="font-display text-lg font-semibold">Ocupação de hoje</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {ocupacao > 70 ? "Quase lotado" : "Tranquilo"} · {ocupacao}% dos horários
            </p>
            <Progress value={ocupacao} className="mt-4" />
          </div>
          <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]">
            <h2 className="font-display text-lg font-semibold">Estoque</h2>
            {estoqueBaixo.length === 0 && (
              <p className="mt-2 text-sm text-muted-foreground">Nenhum produto cadastrado.</p>
            )}
            <ul className="mt-3 space-y-3">
              {estoqueBaixo.map((p) => (
                <li key={p.id} className="flex items-center justify-between text-sm">
                  <span className="truncate pr-3">{p.nome}</span>
                  <Badge variant="outline">{p.estoque} un.</Badge>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
      <div className="mt-6"><CartaoAniversariantes /></div>
    </>
  );
}