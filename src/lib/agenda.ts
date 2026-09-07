import type { Agendamento, Bloqueio, Horario } from "./tipos";

const paraMinutos = (h: string) => {
  const [hh, mm] = h.split(":");
  return Number(hh) * 60 + Number(mm ?? 0);
};

const paraHora = (min: number) =>
  `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

export function diaDaSemana(dataISO: string) {
  const [a, m, d] = dataISO.split("-").map(Number);
  return new Date(Date.UTC(a!, (m ?? 1) - 1, d ?? 1)).getUTCDay();
}

export interface Slot {
  hora: string;
  ocupado: boolean;
  bloqueado: boolean;
  passado: boolean;
}

/** Monta a grade de horários de um dia a partir da configuração salva no banco. */
export function slotsDoDia({
  dataISO,
  horarios,
  bloqueios,
  agendamentos,
  agora = new Date(),
}: {
  dataISO: string;
  horarios: Horario[];
  bloqueios: Bloqueio[];
  agendamentos: Agendamento[];
  agora?: Date;
}): Slot[] {
  const dia = diaDaSemana(dataISO);
  const regras = horarios.filter((h) => h.ativo && h.dia_semana === dia);
  if (regras.length === 0) return [];

  const bloqueiosDoDia = bloqueios.filter((b) => b.data === dataISO);
  if (bloqueiosDoDia.some((b) => !b.hora)) return [];
  const horasBloqueadas = new Set(bloqueiosDoDia.map((b) => b.hora));

  const ocupados = new Set(
    agendamentos
      .filter((a) => a.status !== "cancelado" && a.data_hora.slice(0, 10) === dataISO)
      .map((a) => a.data_hora.slice(11, 16)),
  );

  const horas = new Set<string>();
  for (const r of regras) {
    const passo = Math.max(5, r.intervalo);
    for (let m = paraMinutos(r.inicio); m + passo <= paraMinutos(r.fim) + 1; m += passo) {
      horas.add(paraHora(m));
    }
  }

  const hojeISO = new Date(agora.getTime() - agora.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
  const minutosAgora = agora.getHours() * 60 + agora.getMinutes();

  return [...horas]
    .sort()
    .map((hora) => ({
      hora,
      ocupado: ocupados.has(hora),
      bloqueado: horasBloqueadas.has(hora),
      passado: dataISO < hojeISO || (dataISO === hojeISO && paraMinutos(hora) <= minutosAgora),
    }));
}

export function proximosDias(quantidade = 14, inicio = new Date()) {
  const dias: string[] = [];
  for (let i = 0; i < quantidade; i++) {
    const d = new Date(inicio);
    d.setDate(d.getDate() + i);
    dias.push(new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10));
  }
  return dias;
}
