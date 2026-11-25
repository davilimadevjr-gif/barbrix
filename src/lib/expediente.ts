/** Helpers puros do expediente por profissional (horários "HH:MM"). */
export type Intervalo = { inicio: string; fim: string };
export type Semana = Record<number, Intervalo[]>;

export const hm = (t: string) => t.slice(0, 5);
export const minutos = (t: string) => { const [h, m] = hm(t).split(":").map(Number); return (h ?? 0) * 60 + (m ?? 0); };
export const paraHora = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export function minutosDia(ints: Intervalo[]) {
  return ints.reduce((t, i) => t + Math.max(0, minutos(i.fim) - minutos(i.inicio)), 0);
}

export function formatarDuracao(min: number) {
  const h = Math.floor(min / 60), m = min % 60;
  return m ? `${h}h${String(m).padStart(2, "0")}` : `${h}h`;
}

export function sobrepoe(ints: Intervalo[], novo: Intervalo) {
  return ints.some((i) => minutos(novo.inicio) < minutos(i.fim) && minutos(novo.fim) > minutos(i.inicio));
}

/** Divide um intervalo com uma pausa; null se a pausa não cabe dentro dele. */
export function dividirPausa(i: Intervalo, pausa: Intervalo): [Intervalo, Intervalo] | null {
  const a = minutos(i.inicio), b = minutos(i.fim), p = minutos(pausa.inicio), q = minutos(pausa.fim);
  if (!(a < p && p < q && q < b)) return null;
  return [{ inicio: hm(i.inicio), fim: hm(pausa.inicio) }, { inicio: hm(pausa.fim), fim: hm(i.fim) }];
}

/** Sugere pausa de 1h no meio (arredondada para a hora) para um intervalo. */
export function pausaSugerida(i: Intervalo): Intervalo | null {
  const a = minutos(i.inicio), b = minutos(i.fim);
  if (b - a < 180) return null;
  const meio = Math.round((a + b) / 2 / 60) * 60 - 30;
  const ini = Math.max(a + 60, Math.min(meio, b - 120));
  const hora = Math.floor(ini / 60) * 60;
  return { inicio: paraHora(hora), fim: paraHora(hora + 60) };
}

const seg_sex = [1, 2, 3, 4, 5];
export const MODELOS: { id: string; nome: string; semana: Semana }[] = [
  { id: "comercial", nome: "Comercial (seg–sex 09–18, almoço 12–13)", semana: Object.fromEntries(seg_sex.map((d) => [d, [{ inicio: "09:00", fim: "12:00" }, { inicio: "13:00", fim: "18:00" }]])) },
  { id: "comercial-sab", nome: "Comercial + sábado 09–13", semana: { ...Object.fromEntries(seg_sex.map((d) => [d, [{ inicio: "09:00", fim: "12:00" }, { inicio: "13:00", fim: "18:00" }]])), 6: [{ inicio: "09:00", fim: "13:00" }] } },
];
