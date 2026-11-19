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
        const { receberWebhook } = await import("@/lib/whatsapp.server");
        let bg: ((p: Promise<unknown>) => void) | undefined;
        try {
          const cf = (await import(/* @vite-ignore */ "cloudflare:workers" as string)) as { waitUntil?: (p: Promise<unknown>) => void };
          bg = cf.waitUntil;
        } catch { /* fora do Workers */ }
        return receberWebhook(request, bg);
      },
    },
  },
});
