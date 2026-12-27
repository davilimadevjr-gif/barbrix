import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { type StripeEnv, createStripeClient, getStripeErrorMessage } from "@/lib/stripe.server";

import { LISTA_PERIODOS, PERIODOS, isPeriodo, periodoDoLookup, type Periodo } from "@/lib/periodos";

// Busca o preço do período no Stripe; cria produto/preço na primeira vez (idempotente pelo lookup_key).
async function precoDoPeriodo(stripe: ReturnType<typeof createStripeClient>, periodo: Periodo) {
  const info = PERIODOS[periodo];
  const achado = await stripe.prices.list({ lookup_keys: [info.lookup], active: true, limit: 1 });
  if (achado.data[0]) return achado.data[0];
  const prods = await stripe.products.search({ query: "metadata['operah']:'plano_unico'", limit: 1 });
  const produto = prods.data[0] ?? (await stripe.products.create({ name: "Marrqá", metadata: { operah: "plano_unico" } }));
  return stripe.prices.create({
    product: produto.id,
    currency: "brl",
    unit_amount: Math.round(info.total * 100),
    recurring: { interval: info.intervalo, interval_count: info.intervaloQtd },
    lookup_key: info.lookup,
    nickname: `Marrqá ${info.nome}`,
  });
}

// O ambiente é decidido no servidor pelo endereço do site: prévia = teste, site publicado = real.
function ambiente(): StripeEnv {
  const host = (getRequestHeader("x-forwarded-host") ?? getRequestHeader("host") ?? "").toLowerCase();
  const teste = /localhost|127\.0\.0\.1|id-preview--|-dev\.lovable\.app|lovableproject\.com|sandbox/.test(host);
  return teste ? "sandbox" : "live";
}

async function minhaBarbearia(ctx: { supabase: any; userId: string }) {
  const { data } = await ctx.supabase
    .from("barbearias")
    .select("id, nome")
    .eq("owner_id", ctx.userId)
    .order("created_at")
    .limit(1)
    .maybeSingle();
  if (!data) throw new Error("Estabelecimento não encontrado.");
  const { data: assin } = await ctx.supabase
    .from("assinaturas")
    .select("*")
    .eq("barbearia_id", data.id)
    .maybeSingle();
  return { barbearia: data as { id: string; nome: string }, assin: assin as any };
}

async function resolverCliente(
  stripe: ReturnType<typeof createStripeClient>,
  o: { email?: string | undefined; userId: string; barbeariaId: string; nome: string },
) {
  if (!/^[a-zA-Z0-9_-]+$/.test(o.userId)) throw new Error("Invalid userId");
  const found = await stripe.customers.search({ query: `metadata['userId']:'${o.userId}'`, limit: 1 });
  if (found.data[0]) return found.data[0].id;
  if (o.email) {
    const ex = await stripe.customers.list({ email: o.email, limit: 1 });
    const c = ex.data[0];
    if (c) {
      await stripe.customers.update(c.id, { metadata: { ...c.metadata, userId: o.userId, barbearia_id: o.barbeariaId } });
      return c.id;
    }
  }
  const c = await stripe.customers.create({
    ...(o.email && { email: o.email }),
    name: o.nome,
    metadata: { userId: o.userId, barbearia_id: o.barbeariaId },
  });
  return c.id;
}

const ATIVAS = ["active", "trialing", "past_due"];

export const obterAssinatura = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { sessionId?: string | undefined }) => {
    if (d.sessionId && !/^cs_[a-zA-Z0-9_]+$/.test(d.sessionId)) throw new Error("Sessão inválida");
    return d;
  })
  .handler(async ({ data, context }) => {
    try {
      const env = ambiente();
      let { barbearia, assin } = await minhaBarbearia(context);
      const stripe = createStripeClient(env);
      // Volta do checkout: sincroniza na hora, sem esperar o webhook.
      if (data.sessionId) {
        const s = await stripe.checkout.sessions.retrieve(data.sessionId);
        if (s.metadata?.["barbearia_id"] === barbearia.id && s.subscription) {
          const { sincronizarAssinatura } = await import("@/lib/assinatura.server");
          const sid = typeof s.subscription === "string" ? s.subscription : s.subscription.id;
          await sincronizarAssinatura(stripe, sid, env, barbearia.id);
          ({ assin } = await minhaBarbearia(context));
        }
      }
      const { data: situacao } = await context.supabase.rpc("situacao_assinatura", { _id: barbearia.id });
      let faturas: { id: string; data: string | null; valor: number; status: string | null; url: string | null; pdf: string | null }[] = [];
      if (assin?.stripe_customer_id && assin.environment === env) {
        const lista = await stripe.invoices.list({ customer: assin.stripe_customer_id, limit: 24 });
        faturas = lista.data.map((f) => ({
          id: f.id ?? "",
          data: f.created ? new Date(f.created * 1000).toISOString() : null,
          valor: (f.status === "paid" ? f.amount_paid : f.amount_due) / 100,
          status: f.status ?? null,
          url: f.hosted_invoice_url ?? null,
          pdf: f.invoice_pdf ?? null,
        }));
      }
      return { ambiente: env, situacao: situacao as any, faturas, periodo: assin?.price_id ? periodoDoLookup(assin.price_id) : null };
    } catch (e) {
      return { error: getStripeErrorMessage(e) };
    }
  });

export const iniciarCheckout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { periodo: Periodo; returnUrl: string }) => {
    if (!isPeriodo(d.periodo)) throw new Error("Período inválido");
    if (!/^https?:\/\//.test(d.returnUrl)) throw new Error("URL inválida");
    return d;
  })
  .handler(async ({ data, context }) => {
    try {
      const env = ambiente();
      const { barbearia, assin } = await minhaBarbearia(context);
      if (assin?.stripe_subscription_id && assin.environment === env && ATIVAS.includes(assin.status)) {
        return { error: "Você já tem uma assinatura ativa. Use “Trocar plano”." };
      }
      const stripe = createStripeClient(env);
      const price = await precoDoPeriodo(stripe, data.periodo);
      const { data: u } = await context.supabase.auth.getUser();
      const customer =
        assin?.stripe_customer_id && assin.environment === env
          ? assin.stripe_customer_id
          : await resolverCliente(stripe, {
              email: u.user?.email ?? undefined,
              userId: context.userId,
              barbeariaId: barbearia.id,
              nome: barbearia.nome,
            });
      // Teste grátis: aproveita os dias restantes do teste local (só quem nunca assinou).
      let dias = 0;
      if (!assin?.stripe_subscription_id && assin?.trial_ends_at) {
        dias = Math.floor((new Date(assin.trial_ends_at).getTime() - Date.now()) / 86400000);
      }
      const meta = { barbearia_id: barbearia.id, userId: context.userId };
      const session = await stripe.checkout.sessions.create({
        mode: "subscription",
        ui_mode: "embedded_page",
        locale: "pt-BR",
        line_items: [{ price: price.id, quantity: 1 }],
        customer,
        return_url: data.returnUrl,
        metadata: meta,
        subscription_data: { metadata: meta, ...(dias >= 1 && { trial_period_days: dias }) },
      });
      return { clientSecret: session.client_secret ?? "" };
    } catch (e) {
      return { error: getStripeErrorMessage(e) };
    }
  });

async function configuracaoPortal(stripe: ReturnType<typeof createStripeClient>) {
  const lista = await stripe.billingPortal.configurations.list({ active: true, limit: 100 });
  const existente = lista.data.find((c) => c.metadata?.["barbrix"] === "5");
  const precos = await Promise.all(LISTA_PERIODOS.map((p) => precoDoPeriodo(stripe, p.id)));
  const prices = { data: precos };
  const prod = (p: (typeof prices.data)[number]) => (typeof p.product === "string" ? p.product : p.product.id);
  const produtos = [{ product: prod(prices.data[0]!), prices: prices.data.map((p) => p.id) }];
  if (existente) {
    // O portal existente precisa conhecer os novos preços; as assinaturas atuais não são alteradas.
    await stripe.billingPortal.configurations.update(existente.id, {
      features: {
        subscription_update: {
          enabled: true,
          default_allowed_updates: ["price"],
          proration_behavior: "create_prorations",
          products: produtos,
        },
      },
    });
    return existente.id;
  }
  const conf = await stripe.billingPortal.configurations.create({
    metadata: { barbrix: "5" },
    features: {
      invoice_history: { enabled: true },
      payment_method_update: { enabled: true },
      subscription_cancel: { enabled: true, mode: "at_period_end" },
      subscription_update: {
        enabled: true,
        default_allowed_updates: ["price"],
        proration_behavior: "create_prorations",
        products: produtos,
      },
    },
  });
  return conf.id;
}

export const abrirPortal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { returnUrl: string }) => {
    if (!/^https?:\/\//.test(d.returnUrl)) throw new Error("URL inválida");
    return d;
  })
  .handler(async ({ data, context }) => {
    try {
      const env = ambiente();
      const { assin } = await minhaBarbearia(context);
      if (!assin?.stripe_customer_id || assin.environment !== env) return { error: "Assine um plano primeiro." };
      const stripe = createStripeClient(env);
      const portal = await stripe.billingPortal.sessions.create({
        customer: assin.stripe_customer_id,
        configuration: await configuracaoPortal(stripe),
        return_url: data.returnUrl,
      });
      return { url: portal.url };
    } catch (e) {
      return { error: getStripeErrorMessage(e) };
    }
  });

export const alterarAssinatura = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { acao: "cancelar" | "reativar" | "trocar"; periodo?: Periodo | undefined }) => {
    if (!["cancelar", "reativar", "trocar"].includes(d.acao)) throw new Error("Ação inválida");
    if (d.acao === "trocar" && !isPeriodo(d.periodo)) throw new Error("Período inválido");
    return d;
  })
  .handler(async ({ data, context }) => {
    try {
      const env = ambiente();
      const { barbearia, assin } = await minhaBarbearia(context);
      if (!assin?.stripe_subscription_id || assin.environment !== env || !ATIVAS.includes(assin.status)) {
        return { error: "Nenhuma assinatura ativa para alterar." };
      }
      const stripe = createStripeClient(env);
      if (data.acao === "trocar") {
        const sub = await stripe.subscriptions.retrieve(assin.stripe_subscription_id);
        const preco = await precoDoPeriodo(stripe, data.periodo!);
        if (!sub.items.data[0]) return { error: "Assinatura sem item." };
        await stripe.subscriptions.update(sub.id, {
          items: [{ id: sub.items.data[0].id, price: preco.id }],
          proration_behavior: "create_prorations",
          cancel_at_period_end: false,
        });
      } else {
        await stripe.subscriptions.update(assin.stripe_subscription_id, {
          cancel_at_period_end: data.acao === "cancelar",
        });
      }
      const { sincronizarAssinatura } = await import("@/lib/assinatura.server");
      await sincronizarAssinatura(stripe, assin.stripe_subscription_id, env, barbearia.id);
      return { ok: true as const };
    } catch (e) {
      return { error: getStripeErrorMessage(e) };
    }
  });
