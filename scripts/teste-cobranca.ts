/**
 * Aceite da cobrança (modo teste): trial automático, assinar, webhook repetido, limite de 5 barbeiros,
 * recurso Pro bloqueado, falha de pagamento (carência → leitura), cancelar e reativar.
 * Uso: bun scripts/teste-cobranca.ts   (dev server em localhost:8080)
 */
import { createClient } from "@supabase/supabase-js";
import { createHmac } from "node:crypto";
import { createStripeClient } from "../src/lib/stripe.server";

const admin = createClient(process.env["SUPABASE_URL"]!, process.env["SUPABASE_SERVICE_ROLE_KEY"]!, { auth: { persistSession: false } });
const stripe = createStripeClient("sandbox");
const segredo = process.env["PAYMENTS_SANDBOX_WEBHOOK_SECRET"]!;
const URL_WH = "http://localhost:8080/api/public/payments/webhook?env=sandbox";

let falhas = 0;
const ok = (nome: string, passou: boolean, extra = "") => {
  if (!passou) falhas++;
  console.log(`${passou ? "OK   " : "FALHA"} ${nome}${extra ? " — " + extra : ""}`);
};
async function webhook(id: string, type: string, object: unknown) {
  const body = JSON.stringify({ id, type, data: { object } });
  const t = Math.floor(Date.now() / 1000);
  const sig = createHmac("sha256", segredo).update(`${t}.${body}`).digest("hex");
  const r = await fetch(URL_WH, { method: "POST", body, headers: { "stripe-signature": `t=${t},v1=${sig}`, "content-type": "application/json" } });
  return r.status;
}
const linha = async (id: string) => (await admin.from("assinaturas").select("*").eq("barbearia_id", id).single()).data!;
const acesso = async (id: string) => (await admin.rpc("acesso_barbearia", { _id: id })).data as string;

const slug = `teste-cobranca-${Date.now()}`;
const { data: b, error: eb } = await admin.from("barbearias").insert({ nome: "Teste Cobrança", slug }).select("id").single();
if (eb) throw eb;
const id = b!.id as string;
let customer = "";
try {
  const t0 = await linha(id);
  ok("Barbearia nova começa em teste", t0.status === "trialing" && t0.plano === "trial" && new Date(t0.trial_ends_at).getTime() > Date.now() + 6 * 86400000);
  ok("Teste libera tudo", (await acesso(id)) === "liberado");

  // Assinar o Mensal (cartão de teste aprovado)
  const preco = (await stripe.prices.list({ lookup_keys: ["barbrix_mensal_brl"] })).data[0]!;
  const relogio = await stripe.testHelpers.testClocks.create({ frozen_time: Math.floor(Date.now() / 1000) });
  const c = await stripe.customers.create({ name: "Teste Cobrança", metadata: { barbearia_id: id }, test_clock: relogio.id });
  customer = c.id;
  const pm = await stripe.paymentMethods.attach("pm_card_visa", { customer });
  await stripe.customers.update(customer, { invoice_settings: { default_payment_method: pm.id } });
  const sub = await stripe.subscriptions.create({ customer, items: [{ price: preco.id }], metadata: { barbearia_id: id } });
  const evt = `evt_teste_${Date.now()}`;
  const s1 = await webhook(evt, "customer.subscription.created", sub);
  const s2 = await webhook(evt, "customer.subscription.created", sub);
  const a1 = await linha(id);
  ok("Webhook assinado aceito (2x)", s1 === 200 && s2 === 200, `${s1}/${s2}`);
  ok("Assinatura ativa no Mensal", a1.status === "active" && a1.plano === "mensal" && a1.stripe_subscription_id === sub.id);
  const { count: nAss } = await admin.from("assinaturas").select("*", { count: "exact", head: true }).eq("barbearia_id", id);
  const { count: nEvt } = await admin.from("stripe_eventos").select("*", { count: "exact", head: true }).eq("id", evt);
  ok("Webhook repetido não duplica", nAss === 1 && nEvt === 1, `assinaturas=${nAss} eventos=${nEvt}`);
  ok("Assinatura inválida é rejeitada", (await fetch(URL_WH, { method: "POST", body: "{}", headers: { "stripe-signature": "t=1,v1=00" } })).status === 400);

  // Limite de 5 barbeiros ativos, inclusive em paralelo e direto no banco
  for (let i = 1; i <= 4; i++) await admin.from("barbeiros").insert({ barbearia_id: id, nome: `B${i}` });
  const paralelo = await Promise.all([1, 2, 3].map((i) => admin.from("barbeiros").insert({ barbearia_id: id, nome: `P${i}` })));
  const { count: ativos } = await admin.from("barbeiros").select("*", { count: "exact", head: true }).eq("barbearia_id", id).eq("ativo", true);
  ok("Mensal não passa de 5 barbeiros (inserções simultâneas)", ativos === 5, `ativos=${ativos}, recusados=${paralelo.filter((r) => r.error).length}`);
  const sexto = await admin.from("barbeiros").insert({ barbearia_id: id, nome: "Sexto" });
  ok("6º barbeiro recusado com mensagem", !!sexto.error && /5 barbeiros/.test(sexto.error.message), sexto.error?.message);
  const { data: inativo } = await admin.from("barbeiros").insert({ barbearia_id: id, nome: "Inativo", ativo: false }).select("id").single();
  const reativar = await admin.from("barbeiros").update({ ativo: true }).eq("id", inativo!.id);
  ok("Reativar barbeiro inativo também respeita o limite", !!reativar.error);
  const com = await admin.from("produtos").insert({ barbearia_id: id, nome: "Pomada", preco: 30, comissao_barbeiro: 10 });
  ok("Comissão automática bloqueada no Mensal", !!com.error, com.error?.message);

  // Falha de pagamento → past_due → carência → leitura
  const ruim = await stripe.paymentMethods.attach("pm_card_chargeCustomerFail", { customer });
  await stripe.customers.update(customer, { invoice_settings: { default_payment_method: ruim.id } });
  await stripe.subscriptions.update(sub.id, { default_payment_method: ruim.id });
  // Avança o relógio de teste 32 dias: a renovação é cobrada no cartão que falha.
  await stripe.testHelpers.testClocks.advance(relogio.id, { frozen_time: relogio.frozen_time + 32 * 86400 });
  for (let i = 0; i < 40; i++) {
    if ((await stripe.testHelpers.testClocks.retrieve(relogio.id)).status === "ready") break;
    await new Promise((r) => setTimeout(r, 2000));
  }
  const subPd = await stripe.subscriptions.retrieve(sub.id);
  await webhook(`evt_falha_${Date.now()}`, "invoice.payment_failed", { subscription: sub.id });
  const a2 = await linha(id);
  ok("Pagamento falho → past_due", subPd.status === "past_due" && a2.status === "past_due" && !!a2.past_due_desde, `stripe=${subPd.status} banco=${a2.status}`);
  ok("Carência de 5 dias", (await acesso(id)) === "carencia");
  await admin.from("assinaturas").update({ past_due_desde: new Date(Date.now() - 6 * 86400000).toISOString() }).eq("barbearia_id", id);
  ok("Após 5 dias → modo leitura", (await acesso(id)) === "leitura");
  const cat = (await admin.rpc("catalogo_publico", { _slug: slug })).data as { barbearia: { disponivel: boolean } };
  ok("Página pública indisponível", cat.barbearia.disponivel === false);
  const { count: aindaLa } = await admin.from("barbeiros").select("*", { count: "exact", head: true }).eq("barbearia_id", id);
  ok("Nenhum dado apagado", (aindaLa ?? 0) >= 5);

  // Cancelar
  const cancelada = await stripe.subscriptions.cancel(sub.id);
  await webhook(`evt_cancel_${Date.now()}`, "customer.subscription.deleted", cancelada);
  const a3 = await linha(id);
  ok("Cancelada → leitura", a3.status === "canceled" && (await acesso(id)) === "leitura");

  // Reativar com cartão bom (nova assinatura Pro)
  const bom = await stripe.paymentMethods.attach("pm_card_visa", { customer });
  await stripe.customers.update(customer, { invoice_settings: { default_payment_method: bom.id } });
  const pro = (await stripe.prices.list({ lookup_keys: ["barbrix_pro_brl"] })).data[0]!;
  const nova = await stripe.subscriptions.create({ customer, items: [{ price: pro.id }], metadata: { barbearia_id: id } });
  await webhook(`evt_reativa_${Date.now()}`, "customer.subscription.created", nova);
  // evento atrasado da assinatura antiga não pode derrubar a nova
  await webhook(`evt_atrasado_${Date.now()}`, "customer.subscription.deleted", cancelada);
  const a4 = await linha(id);
  ok("Reativada no Pro e liberada", a4.status === "active" && a4.plano === "pro" && a4.stripe_subscription_id === nova.id && (await acesso(id)) === "liberado");
  const extra = await admin.from("barbeiros").insert({ barbearia_id: id, nome: "Sétimo" });
  ok("Pro libera barbeiros ilimitados", !extra.error, extra.error?.message);
  await stripe.subscriptions.cancel(nova.id);
} finally {
  await admin.from("barbearias").delete().eq("id", id);
  if (customer) await stripe.customers.del(customer).catch(() => null);
  const clocks = await stripe.testHelpers.testClocks.list({ limit: 10 }).catch(() => null);
  for (const k of clocks?.data ?? []) if (k.name == null) await stripe.testHelpers.testClocks.del(k.id).catch(() => null);
}
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTodos os critérios passaram.");
process.exit(falhas ? 1 : 0);
