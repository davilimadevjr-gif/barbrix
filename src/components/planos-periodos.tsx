import type { ReactNode } from "react";
import { Check, Gift } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  BONUS_ANUAL,
  DESTAQUES_PLANO,
  LISTA_PERIODOS,
  PERIODOS,
  economia,
  porMes,
  type InfoPeriodo,
  type Periodo,
} from "@/lib/periodos";

const brl = (v: number) =>
  v.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: v % 1 ? 2 : 0,
  });

// Cada cartão mostra só o que ajuda a escolher: as funções são as mesmas nos dois.
function beneficios(p: InfoPeriodo) {
  if (p.id !== "anual") return ["Todas as funções do sistema", ...DESTAQUES_PLANO.slice(0, 3)];
  return [
    "Tudo do plano mensal",
    `${brl(economia(p))} a menos por ano`,
    "Preço travado por 12 meses",
    "Uma única cobrança no ano",
  ];
}

/** Cartões do plano único: mesmas funções, duas formas de pagamento. */
export function PlanosPeriodos({
  atual,
  acao,
}: {
  atual?: Periodo | null;
  acao: (p: InfoPeriodo, ehAtual: boolean, destaque: boolean) => ReactNode;
}) {
  return (
    <div className="grid items-start gap-5 md:grid-cols-2">
      {LISTA_PERIODOS.map((p) => {
        const destaque = p.id === "anual";
        const ehAtual = atual === p.id;
        return (
          <div
            key={p.id}
            className={`relative flex flex-col rounded-3xl border bg-card p-6 text-left ${
              destaque
                ? "order-first border-2 border-primary shadow-[var(--shadow-lift)] md:order-none md:-mt-3 md:p-8"
                : "border-border md:mt-3"
            } ${ehAtual ? "ring-2 ring-brand/40" : ""}`}
          >
            {(ehAtual || destaque) && (
              <Badge className="absolute -top-3 left-6 bg-primary text-primary-foreground">
                {ehAtual ? "Seu plano" : `${p.descontoPct}% de desconto`}
              </Badge>
            )}
            <p className="font-display text-lg font-semibold">{p.nome}</p>
            {destaque && (
              <p className="mt-3 text-muted-foreground">
                <s aria-label={`De ${brl(PERIODOS.mensal.total)} por mês`}>
                  {brl(PERIODOS.mensal.total)}/mês
                </s>
              </p>
            )}
            <p className={`font-display text-5xl font-bold ${destaque ? "" : "mt-3"}`}>
              {brl(porMes(p))}
              <span className="text-base font-medium text-muted-foreground">/mês</span>
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {destaque ? (
                <>
                  <s>{brl(PERIODOS.mensal.total * p.meses)}</s> {brl(p.total)} por ano, cobrado de
                  uma vez
                </>
              ) : (
                "Cobrado todo mês, cancele quando quiser"
              )}
            </p>
            {destaque && (
              <p className="mt-3 w-fit rounded-full bg-success/15 px-3 py-1 text-sm font-semibold">
                Você economiza {brl(economia(p))} por ano
              </p>
            )}
            <ul className="mt-5 space-y-2 text-sm">
              {beneficios(p).map((f) => (
                <li key={f} className="flex gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" /> {f}
                </li>
              ))}
              {destaque &&
                BONUS_ANUAL.map((b) => (
                  <li key={b.nome} className="flex gap-2 font-semibold">
                    <Gift className="mt-0.5 h-4 w-4 shrink-0" /> Bônus: {b.nome}
                  </li>
                ))}
            </ul>
            <div className="mt-6">{acao(p, ehAtual, destaque)}</div>
          </div>
        );
      })}
    </div>
  );
}
