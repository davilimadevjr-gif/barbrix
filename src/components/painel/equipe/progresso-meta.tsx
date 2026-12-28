import { percentualDe, type Meta } from "@/lib/equipe";
import { brl } from "@/lib/tipos";

/** Barras de meta do mês; sem meta definida, mostra só o realizado. */
export function ProgressoMeta({ meta }: { meta: Meta }) {
  const linhas = [
    { rotulo: "Faturamento", feito: Number(meta.faturamento), alvo: Number(meta.meta_faturamento), f: brl },
    { rotulo: "Atendimentos", feito: Number(meta.atendimentos), alvo: Number(meta.meta_atendimentos), f: String },
  ];
  return (
    <div className="space-y-2">
      {linhas.map((l) => {
        const pct = percentualDe(l.feito, l.alvo);
        return (
          <div key={l.rotulo}>
            <div className="flex justify-between gap-3 text-xs">
              <span className="text-muted-foreground">{l.rotulo}</span>
              <span className="tabular-nums">{l.f(l.feito)}{pct === null ? "" : ` de ${l.f(l.alvo)} · ${pct}%`}</span>
            </div>
            {pct !== null && (
              <div role="progressbar" aria-label={l.rotulo} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className="mt-1 h-2 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
