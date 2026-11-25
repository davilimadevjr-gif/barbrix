import { MESES } from "@/lib/aniversario";

/** Seletor de dia e mês (sem ano). */
export function CampoAniversario({ valor, onChange, id = "aniv" }: { valor: { dia: number; mes: number } | null; onChange: (v: { dia: number; mes: number } | null) => void; id?: string }) {
  const dia = valor?.dia ?? 0, mes = valor?.mes ?? 0;
  const set = (d: number, m: number) => onChange(d && m ? { dia: d, mes: m } : d || m ? { dia: d, mes: m } : null);
  const cls = "min-h-11 w-full rounded-md border border-input bg-background px-3 text-sm";
  return (
    <div className="grid grid-cols-[1fr_2fr] gap-2">
      <select id={`${id}-dia`} aria-label="Dia do aniversário" className={cls} value={dia} onChange={(e) => set(Number(e.target.value), mes)}>
        <option value={0}>Dia</option>
        {Array.from({ length: 31 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
      </select>
      <select id={`${id}-mes`} aria-label="Mês do aniversário" className={cls} value={mes} onChange={(e) => set(dia, Number(e.target.value))}>
        <option value={0}>Mês</option>
        {MESES.map((m, i) => <option key={m} value={i + 1}>{m[0]!.toUpperCase() + m.slice(1)}</option>)}
      </select>
    </div>
  );
}
