import type { ReactNode } from "react";
import { Check, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { FUNCOES_PLANO, LISTA_PERIODOS, economia, porMes, type InfoPeriodo, type Periodo } from "@/lib/periodos";

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: v % 1 ? 2 : 0 });

const cobranca = (p: InfoPeriodo) =>
  p.id === "mensal" ? "Cobrado todo mês" : p.id === "bimestral" ? `${brl(p.total)} a cada 2 meses` : `${brl(p.total)} por ano`;

/** Cartões do plano único: mesmas funções, três períodos de pagamento. */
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
      <div className="grid gap-4 md:grid-cols-3">
        {LISTA_PERIODOS.map((p) => {
          const destaque = p.id === "anual";
          const ehAtual = atual === p.id;
          const eco = economia(p);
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
                  <Badge className="bg-brand text-brand-foreground"><Sparkles className="mr-1 h-3 w-3" /> Mais vantajoso</Badge>
                ) : null}
                {p.descontoPct > 0 && <Badge variant="secondary" className="bg-success/15 text-success">-{p.descontoPct}%</Badge>}
              </div>
              <p className="mt-1 font-display text-lg font-semibold">{p.nome}</p>
              <p className="mt-1 font-display text-4xl font-bold">
                {brl(porMes(p))}<span className="text-base font-medium text-muted-foreground">/mês</span>
              </p>
              <p className="mt-1 text-sm text-muted-foreground">{cobranca(p)}</p>
              <p className={`mt-2 text-sm font-medium ${eco > 0 ? "text-success" : "text-muted-foreground"}`}>
                {eco > 0 ? `Você economiza ${brl(eco)}` : "Sem fidelidade, cancele quando quiser"}
              </p>
              <div className="mt-auto pt-5">{acao(p, ehAtual, destaque)}</div>
            </div>
          );
        })}
      </div>
      <div className={`mt-4 rounded-2xl border border-border bg-card/60 p-5 ${compacto ? "" : "sm:p-6"}`}>
        <p className="text-sm font-semibold">Todos os períodos incluem tudo:</p>
        <ul className="mt-3 grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {FUNCOES_PLANO.map((f) => (
            <li key={f} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-success" /> {f}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
