import { createFileRoute } from "@tanstack/react-router";

/** Webhook único do app da Meta para todas as barbearias. */
export const Route = createFileRoute("/api/public/whatsapp/webhook")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const u = new URL(request.url);
        const esperado = process.env["WHATSAPP_VERIFY_TOKEN"];
        if (esperado && u.searchParams.get("hub.mode") === "subscribe" && u.searchParams.get("hub.verify_token") === esperado)
          return new Response(u.searchParams.get("hub.challenge") ?? "", { status: 200 });
        return new Response("Forbidden", { status: 403 });
      },
      POST: async ({ request }) => {
        const corpo = await request.text();
        if (corpo.length > 2_000_000) return new Response("Too large", { status: 413 });
        const { assinaturaValida, guardarEventos, processarEvento } = await import("@/lib/whatsapp.server");
        if (!(await assinaturaValida(corpo, request.headers.get("x-hub-signature-256")))) return new Response("Unauthorized", { status: 401 });
        let payload: Record<string, unknown>;
        try { payload = JSON.parse(corpo); } catch { return new Response("Bad request", { status: 400 }); }
        let ids: string[];
        try { ids = await guardarEventos(payload); } catch { return new Response("Retry", { status: 500 }); }
        const trabalho = (async () => { for (const id of ids) await processarEvento(id); })();
        // Em produção responde já e processa em segundo plano; o agendador retoma o que sobrar.
        try {
          const cf = (await import(/* @vite-ignore */ "cloudflare:workers" as string)) as { waitUntil?: (p: Promise<unknown>) => void };
          if (cf.waitUntil) { cf.waitUntil(trabalho); return new Response("ok"); }
        } catch { /* fora do Workers */ }
        await trabalho;
        return new Response("ok");
      },
    },
  },
});
