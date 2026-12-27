// Lembretes programados por cliente (seguro para navegador e servidor).
// A data oficial do próximo envio vem do banco (`_proximo_lembrete`); aqui é só a prévia na tela.
export type Frequencia = "semanal" | "quinzenal" | "mensal";

export const FREQUENCIAS: { valor: Frequencia; nome: string }[] = [
  { valor: "semanal", nome: "Toda semana" },
  { valor: "quinzenal", nome: "A cada 15 dias" },
  { valor: "mensal", nome: "Todo mês" },
];
export const DIAS_SEMANA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"] as const;
export const TEXTO_PADRAO = "Está na hora de renovar o corte. Que tal agendar seu próximo horário?";
export const TIPO_ENVIO = "lembrete_programado";

/** Horários de meia em meia hora, das 06:00 às 22:30. */
export const HORARIOS: string[] = Array.from({ length: 34 }, (_, i) => `${String(6 + Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);

const p2 = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`;

/** Agora no relógio da barbearia, como "AAAA-MM-DD HH:MM". */
export function agoraParede(fuso: string, agora = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: fuso, dateStyle: "short", timeStyle: "short" }).format(agora);
}

/** Próximo envio no relógio da barbearia ("AAAA-MM-DD HH:MM"), estritamente depois de `parede`. */
export function proximoLembrete(freq: Frequencia, diaSemana: number | null, diaMes: number | null, hora: string, parede: string) {
  const hhmm = hora.slice(0, 5);
  const [a = 1970, m = 1, d = 1] = parede.slice(0, 10).split("-").map(Number);
  if (freq === "mensal") {
    const dia = Math.min(Math.max(diaMes ?? 1, 1), 31);
    for (let i = 0; ; i++) {
      const ultimo = new Date(Date.UTC(a, m - 1 + i + 1, 0)).getUTCDate();
      const c = `${iso(new Date(Date.UTC(a, m - 1 + i, Math.min(dia, ultimo))))} ${hhmm}`;
      if (c > parede) return c;
    }
  }
  const hoje = new Date(Date.UTC(a, m - 1, d));
  const salto = (((diaSemana ?? 0) - hoje.getUTCDay()) % 7 + 7) % 7;
  const c = new Date(hoje.getTime() + salto * 864e5);
  const s = `${iso(c)} ${hhmm}`;
  return s > parede ? s : `${iso(new Date(c.getTime() + 7 * 864e5))} ${hhmm}`;
}

/** "Toda segunda às 10:00", "A cada 15 dias, na sexta às 09:30", "Todo dia 5 às 10:00". */
export function resumoLembrete(l: { frequencia: string; dia_semana: number | null; dia_mes: number | null; hora: string }) {
  const h = l.hora.slice(0, 5);
  if (l.frequencia === "mensal") return `Todo dia ${l.dia_mes ?? 1} às ${h}`;
  const dia = (DIAS_SEMANA[l.dia_semana ?? 0] ?? "Domingo").toLowerCase();
  return l.frequencia === "quinzenal" ? `A cada 15 dias, ${dia} às ${h}` : `Toda semana, ${dia} às ${h}`;
}

/** "AAAA-MM-DD HH:MM" → "seg., 21/12 às 10:00". */
export function paredeBR(parede: string) {
  const [a = 1970, m = 1, d = 1] = parede.slice(0, 10).split("-").map(Number);
  const sem = ["dom.", "seg.", "ter.", "qua.", "qui.", "sex.", "sáb."][new Date(Date.UTC(a, m - 1, d)).getUTCDay()];
  return `${sem}, ${p2(d)}/${p2(m)} às ${parede.slice(11, 16)}`;
}
