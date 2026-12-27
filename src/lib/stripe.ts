import { loadStripe, type Stripe } from "@stripe/stripe-js";

const clientToken = import.meta.env["VITE_STRIPE_PUBLISHABLE_KEY"] as string | undefined;

let stripePromise: Promise<Stripe | null> | null = null;

export function getStripe(): Promise<Stripe | null> {
  if (!clientToken?.startsWith("pk_test_") && !clientToken?.startsWith("pk_live_")) {
    throw new Error("Pagamentos ainda não configurados para esta versão. Conclua a ativação do Stripe.");
  }
  if (!stripePromise) stripePromise = loadStripe(clientToken);
  return stripePromise;
}
