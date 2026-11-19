// Sincroniza a assinatura do Stripe com a tabela assinaturas (idempotente: lê o estado atual no Stripe).
import type Stripe from "stripe";
import type { StripeEnv } from "@/lib/stripe.server";

export const PRECOS = { mensal: "barbrix_mensal_brl", pro: "barbrix_pro_brl" } as const;

export function planoDoPreco(lookup: string | null | undefined): "mensal" | "pro" {
  return lookup === PRECOS.pro ? "pro" : "mensal";
}

const iso = (s: number | null | undefined) => (s ? new Date(s * 1000).toISOString() : null);

export async function sincronizarAssinatura(
  stripe: Stripe,
  subscriptionId: string,
  env: StripeEnv,
  barbeariaHint?: string | null,
) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const sub = await stripe.subscriptions.retrieve(subscriptionId);
  let barbeariaId = (sub.metadata?.["barbearia_id"] as string | undefined) || barbeariaHint || null;
  if (!barbeariaId) {
    const { data } = await supabaseAdmin
      .from("assinaturas")
      .select("barbearia_id")
      .eq("stripe_subscription_id", sub.id)
      .maybeSingle();
    barbeariaId = data?.barbearia_id ?? null;
  }
  if (!barbeariaId) {
    console.error("Assinatura sem barbearia_id:", sub.id);
    return;
  }

  const { data: atual } = await supabaseAdmin
    .from("assinaturas")
    .select("stripe_subscription_id, status")
    .eq("barbearia_id", barbeariaId)
    .maybeSingle();
  // Evento atrasado de uma assinatura antiga não sobrescreve a assinatura nova.
  if (
    atual?.stripe_subscription_id &&
    atual.stripe_subscription_id !== sub.id &&
    ["active", "trialing", "past_due"].includes(atual.status) &&
    !["active", "trialing", "past_due"].includes(sub.status)
  ) {
    return;
  }

  const item = sub.items?.data?.[0];
  const lookup = item?.price?.lookup_key ?? (item?.price?.metadata?.["lovable_external_id"] as string | undefined);
  const periodEnd = (item as { current_period_end?: number } | undefined)?.current_period_end
    ?? (sub as unknown as { current_period_end?: number }).current_period_end;
  const customer = typeof sub.customer === "string" ? sub.customer : sub.customer.id;

  const { error } = await supabaseAdmin.from("assinaturas").upsert(
    {
      barbearia_id: barbeariaId,
      stripe_customer_id: customer,
      stripe_subscription_id: sub.id,
      price_id: lookup ?? item?.price?.id ?? null,
      plano: planoDoPreco(lookup),
      status: sub.status,
      trial_ends_at: iso(sub.trial_end),
      current_period_end: iso(periodEnd),
      cancel_at_period_end: sub.cancel_at_period_end ?? false,
      environment: env,
    },
    { onConflict: "barbearia_id" },
  );
  if (error) throw error;
}
