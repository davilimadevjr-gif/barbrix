import { createFileRoute } from "@tanstack/react-router";
import { type StripeEnv, createStripeClient, verifyWebhook } from "@/lib/stripe.server";

function idDaAssinatura(obj: any): string | null {
  const s = obj?.subscription ?? obj?.parent?.subscription_details?.subscription;
  return typeof s === "string" ? s : (s?.id ?? null);
}

async function processar(request: Request, env: StripeEnv) {
  const event = await verifyWebhook(request, env);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { sincronizarAssinatura } = await import("@/lib/assinatura.server");

  // Idempotência: evento já processado é ignorado.
  const { data: visto } = await supabaseAdmin.from("stripe_eventos").select("id").eq("id", event.id).maybeSingle();
  if (visto) return;

  const obj = event.data.object;
  const stripe = createStripeClient(env);
  switch (event.type) {
    case "checkout.session.completed":
      if (obj.mode === "subscription" && obj.subscription) {
        await sincronizarAssinatura(stripe, idDaAssinatura(obj)!, env, obj.metadata?.barbearia_id);
      }
      break;
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
      await sincronizarAssinatura(stripe, obj.id, env);
      break;
    case "invoice.paid":
    case "invoice.payment_failed": {
      const sid = idDaAssinatura(obj);
      if (sid) await sincronizarAssinatura(stripe, sid, env);
      break;
    }
    default:
      console.info("Evento não tratado:", event.type);
  }

  await supabaseAdmin
    .from("stripe_eventos")
    .upsert({ id: event.id, tipo: event.type, ambiente: env }, { onConflict: "id", ignoreDuplicates: true });
}

export const Route = createFileRoute("/api/public/payments/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const rawEnv = new URL(request.url).searchParams.get("env");
        if (rawEnv !== "sandbox" && rawEnv !== "live") {
          return Response.json({ received: true, ignored: "invalid env" });
        }
        try {
          await processar(request, rawEnv);
          return Response.json({ received: true });
        } catch (e) {
          console.error("Webhook error:", e);
          return new Response("Webhook error", { status: 400 });
        }
      },
    },
  },
});
