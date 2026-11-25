import type { ReactNode } from "react";
import { Check, CalendarCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { GRUPOS_FUNCOES, LISTA_PERIODOS, porMes, type InfoPeriodo, type Periodo } from "@/lib/periodos";

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: v % 1 ? 2 : 0 });

const cobranca = (p: InfoPeriodo) =>
  p.id === "anual" ? `${brl(p.total)} por ano (12 x ${brl(porMes(p))})` : "Cobrado todo mês";

/** Cartões do plano único: mesmas funções, duas formas de pagamento. */
export function PlanosPeriodos({
  atual,
  acao,
  compacto = false,
}: {
  atual?: Periodo | null;
  acao: (p: InfoPeriodo, ehAtual: boolean, destaque: boolean) => ReactNode;
  compacto?: boolean;
}) {
  return (
    <div>
      <div className="grid gap-4 md:grid-cols-2">
        {LISTA_PERIODOS.map((p) => {
          const destaque = p.id === "anual";
          const ehAtual = atual === p.id;
          return (
            <div
              key={p.id}
              className={`relative flex flex-col rounded-2xl border bg-card p-5 transition-all duration-300 hover:-translate-y-1 hover:shadow-[var(--shadow-lift)] sm:p-6 ${
                ehAtual ? "border-brand ring-2 ring-brand/30" : destaque ? "border-brand shadow-[var(--shadow-lift)]" : "border-border"
              }`}
            >
              <div className="absolute -top-3 left-5 flex gap-2">
                {ehAtual ? (
                  <Badge className="bg-brand text-brand-foreground">Seu plano</Badge>
                ) : destaque ? (
                  <Badge className="bg-brand text-brand-foreground"><CalendarCheck className="mr-1 h-3 w-3" /> Pague uma vez por ano</Badge>
                ) : null}
              </div>
              <p className="mt-1 font-display text-lg font-semibold">{p.nome}</p>
              <p className="mt-1 font-display text-4xl font-bold">
                {brl(porMes(p))}<span className="text-base font-medium text-muted-foreground">/mês</span>
              </p>
              <p className="mt-1 text-sm text-muted-foreground">{cobranca(p)}</p>
              <p className="mt-2 text-sm font-medium text-muted-foreground">
                {p.id === "anual" ? "Preço travado por 12 meses, sem se preocupar com cobrança todo mês" : "Sem fidelidade, cancele quando quiser"}
              </p>
              <div className="mt-auto pt-5">{acao(p, ehAtual, destaque)}</div>
            </div>
          );
        })}
      </div>
      <div className={`mt-4 rounded-2xl border border-border bg-card/60 p-5 ${compacto ? "" : "sm:p-6"}`}>
        <p className="text-sm font-semibold">O que está incluído</p>
        <p className="mt-1 text-sm text-muted-foreground">Mensal e anual têm exatamente as mesmas funções; muda só a forma de pagar.</p>
        <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {GRUPOS_FUNCOES.map((g) => (
            <div key={g.titulo}>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{g.titulo}</p>
              <ul className="mt-2 space-y-1.5 text-sm">
                {g.itens.map((f) => (
                  <li key={f} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-success" /> {f}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
