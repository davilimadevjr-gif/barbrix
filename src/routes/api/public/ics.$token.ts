import { createFileRoute } from "@tanstack/react-router";

const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const esc = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, "\\n");

/** Arquivo de calendário de um agendamento. Só abre com o link assinado do próprio agendamento. */
export const Route = createFileRoute("/api/public/ics/$token")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const segredo = process.env["AGENDA_TOKEN_SECRET"];
        if (!segredo || params.token.length > 200) return new Response("Not found", { status: 404 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data } = await supabaseAdmin.rpc("detalhes_agendamento", { _token: params.token, _segredo: segredo });
        const d = data as { ok: boolean; id: string; inicio: string; servico?: { nome: string; duracao: number }; barbeiro?: { nome: string | null }; barbearia: { nome: string } } | null;
        if (!d?.ok) return new Response("Link inválido ou expirado", { status: 404 });
        const ini = new Date(d.inicio);
        const fim = new Date(ini.getTime() + (d.servico?.duracao ?? 30) * 60_000);
        const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Barbrix//PT-BR", "BEGIN:VEVENT", `UID:${d.id}@barbrix`,
          `DTSTAMP:${fmt(new Date())}`, `DTSTART:${fmt(ini)}`, `DTEND:${fmt(fim)}`,
          `SUMMARY:${esc(`${d.servico?.nome ?? "Horário"} — ${d.barbearia.nome}`)}`,
          `DESCRIPTION:${esc(d.barbeiro?.nome ? `Com ${d.barbeiro.nome}` : "")}`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
        return new Response(ics, { headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'attachment; filename="agendamento.ics"' } });
      },
    },
  },
});
