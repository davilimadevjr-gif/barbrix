// Calendário no formato que Google, Apple e Outlook assinam por endereço.
const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const esc = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, "\\n");

export interface EventoAgenda { id: string; inicio: string; fim: string; status: string; cliente: string; servico: string | null; profissional: string | null }

export function calendario(nome: string, eventos: EventoAgenda[], agora = new Date()) {
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Marrqa//PT-BR", "CALSCALE:GREGORIAN", `X-WR-CALNAME:${esc(nome)}`,
    ...eventos.flatMap((e) => [
      "BEGIN:VEVENT", `UID:${e.id}@marrqa`, `DTSTAMP:${fmt(agora)}`, `DTSTART:${fmt(new Date(e.inicio))}`, `DTEND:${fmt(new Date(e.fim))}`,
      `SUMMARY:${esc(`${e.servico ?? "Atendimento"} — ${e.cliente}`)}`,
      `DESCRIPTION:${esc(e.profissional ? `Com ${e.profissional}` : "")}`,
      `STATUS:${e.status === "pendente" ? "TENTATIVE" : "CONFIRMED"}`, "END:VEVENT",
    ]),
    "END:VCALENDAR", "",
  ].join("\r\n");
}
