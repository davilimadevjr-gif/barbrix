import type { Horario } from "./tipos";

export const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const hm = (t: string) => t.slice(0, 5);

/** Turnos ativos de cada dia (0 = domingo), em ordem. */
export function semanaDe(horarios: Horario[]) {
  return DIAS.map((_, dia) =>
    horarios.filter((h) => h.ativo && h.dia_semana === dia).map((h) => ({ inicio: hm(h.inicio), fim: hm(h.fim) })).sort((a, b) => a.inicio.localeCompare(b.inicio)),
  );
}

/** Dia da semana e "HH:MM" no fuso do estabelecimento, não no de quem visita. */
export function agoraNo(fuso: string, data = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: fuso, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(data)
      .map((x) => [x.type, x.value]),
  );
  return { dia: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p["weekday"]!), hora: `${p["hour"]}:${p["minute"]}` };
}

/** Situação pelo expediente cadastrado (não considera folgas pontuais). Null se não há expediente. */
export function situacaoAgora(horarios: Horario[], fuso: string, data = new Date()): { aberto: boolean; texto: string } | null {
  const semana = semanaDe(horarios);
  if (semana.every((d) => d.length === 0)) return null;
  const { dia, hora } = agoraNo(fuso, data);
  const atual = semana[dia]!.find((t) => t.inicio <= hora && hora < t.fim);
  if (atual) return { aberto: true, texto: `Aberto agora · fecha às ${atual.fim}` };
  for (let i = 0; i <= 7; i++) {
    const d = (dia + i) % 7;
    const proximo = semana[d]!.find((t) => i > 0 || t.inicio > hora);
    if (proximo) {
      const quando = i === 0 ? "hoje" : i === 1 ? "amanhã" : DIAS[d]!.toLowerCase();
      return { aberto: false, texto: `Fechado · abre ${quando} às ${proximo.inicio}` };
    }
  }
  return null;
}
