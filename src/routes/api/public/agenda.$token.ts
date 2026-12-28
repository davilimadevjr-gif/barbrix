import { createFileRoute } from "@tanstack/react-router";
import { calendario, type EventoAgenda } from "@/lib/ics";

/** Agenda assinável. O token no endereço é a chave; o dono pode trocar ou remover. */
export const Route = createFileRoute("/api/public/agenda/$token")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const token = params.token.replace(/\.ics$/, "");
        if (!/^[0-9a-f]{48}$/.test(token)) return new Response("Not found", { status: 404 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        // Função da migração 0044, ainda fora dos tipos gerados.
        const { data } = await (supabaseAdmin.rpc as unknown as (f: string, a: object) => Promise<{ data: unknown }>).call(supabaseAdmin, "agenda_link_eventos", { _token: token });
        const d = data as { nome: string; eventos: EventoAgenda[] } | null;
        if (!d) return new Response("Not found", { status: 404 });
        return new Response(calendario(d.nome, d.eventos), { headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "private, no-store" } });
      },
    },
  },
});
