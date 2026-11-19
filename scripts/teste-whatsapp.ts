/**
 * Aceite da integração WhatsApp (Meta simulada: as chamadas à Graph API são interceptadas).
 * Uso: bun scripts/teste-whatsapp.ts — cria 2 barbearias de teste e apaga no fim. Faz chamadas reais à IA.
 */
import { createClient } from "@supabase/supabase-js";
process.env["WHATSAPP_CRYPTO_KEY"] ??= crypto.randomUUID() + crypto.randomUUID();
const wa = await import("../src/lib/whatsapp.server");
const { agoraNoFuso, somarDias } = await import("../src/lib/tipos");

const enviados: { to: string; body: Record<string, unknown> }[] = [];
const fetchReal = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input);
  if (!url.startsWith("https://graph.facebook.com/")) return fetchReal(input, init);
  const body = init?.body ? JSON.parse(String(init.body)) : {};
  if (url.endsWith("/messages")) { enviados.push({ to: body.to, body }); return Response.json({ messages: [{ id: `wamid.out${enviados.length}${Date.now()}` }] }); }
  return Response.json({ display_phone_number: "+55 85 0000-0000" });
}) as typeof fetch;

const admin = createClient(process.env["SUPABASE_URL"]!, process.env["SUPABASE_SERVICE_ROLE_KEY"]!, { auth: { persistSession: false } });
let falhas = 0;
const ok = (n: string, p: boolean, x = "") => { if (!p) falhas++; console.log(`${p ? "OK   " : "FALHA"} ${n}${x ? " — " + x : ""}`); };
const FUSO = "America/Fortaleza";
const ids: string[] = [];
const criar = async (nome: string, pnid: string) => {
  const { data: b, error } = await admin.from("barbearias").insert({ nome, slug: `teste-wa-${pnid}-${Date.now()}`, fuso: FUSO }).select("id").single();
  if (error) throw error;
  ids.push(b!.id);
  await admin.from("assinaturas").update({ plano: "pro", status: "active", current_period_end: new Date(Date.now() + 30 * 864e5).toISOString() }).eq("barbearia_id", b!.id);
  await admin.from("ia_config").insert({ barbearia_id: b!.id, ativo: true });
  await admin.from("whatsapp_config").insert({ barbearia_id: b!.id, phone_number_id: pnid, waba_id: "1", token_cifrado: await wa.cifrar("token-falso"), lembrete_horas: [2] });
  return b!.id as string;
};
const payload = (pnid: string, id: string, from: string, texto: string, extra: Record<string, unknown> = {}) => ({
  entry: [{ changes: [{ field: "messages", value: { metadata: { phone_number_id: pnid }, messages: [{ id, from, type: "text", text: { body: texto }, ...extra }] } }] }],
});
const receber = async (p: unknown) => { for (const i of await wa.guardarEventos(p as Record<string, unknown>)) await wa.processarEvento(i); };

try {
  const A = await criar("Barbearia A", `9${Date.now()}1`);
  const B = await criar("Barbearia B", `9${Date.now()}2`);
  const pnA = (await admin.from("whatsapp_config").select("phone_number_id").eq("barbearia_id", A).single()).data!.phone_number_id;
  const tel = "5585911112222";

  // 1. mensagem real gera resposta (aviso LGPD + resposta da IA)
  const p1 = payload(pnA, `wamid.in${Date.now()}`, tel, "Oi, vocês abrem amanhã?");
  await receber(p1);
  const n1 = enviados.length;
  ok("Mensagem gera resposta", n1 >= 2, `${n1} envio(s)`);
  ok("Primeira mensagem avisa que é assistente virtual", String((enviados[0]?.body["text"] as { body: string })?.body).includes("assistente virtual"));
  // 2. reenvio da Meta não responde de novo
  await receber(p1);
  ok("Reenvio não responde duas vezes", enviados.length === n1);
  // 3. isolamento
  const { count: cB } = await admin.from("conversas").select("*", { count: "exact", head: true }).eq("barbearia_id", B);
  ok("Barbearia B não recebe conversa da A", cB === 0);
  // 4. handoff pausa a IA; resposta humana chega
  const conv = (await admin.from("conversas").select("id").eq("barbearia_id", A).eq("telefone", tel).single()).data!;
  await admin.from("conversas").update({ status: "humano" }).eq("id", conv.id);
  const antes = enviados.length;
  await receber(payload(pnA, `wamid.in2${Date.now()}`, tel, "Quero falar com alguém"));
  ok("Em modo humano a IA não responde", enviados.length === antes);
  const h = await wa.enviarEGravar(A, conv.id, tel, "Oi, aqui é o Carlos da barbearia!", "humano");
  ok("Resposta humana enviada ao cliente", h.ok && enviados.at(-1)?.to === tel);
  // 5. status de entrega atualiza
  const out = (await admin.from("mensagens").select("wa_saida_id").eq("conversa_id", conv.id).eq("papel", "humano").single()).data!.wa_saida_id!;
  await receber({ entry: [{ changes: [{ field: "messages", value: { metadata: { phone_number_id: pnA }, statuses: [{ id: out, status: "delivered", recipient_id: tel }] } }] }] });
  await receber({ entry: [{ changes: [{ field: "messages", value: { metadata: { phone_number_id: pnA }, statuses: [{ id: out, status: "sent", recipient_id: tel }] } }] }] });
  ok("Status 'entregue' não volta para 'enviada'", (await admin.from("mensagens").select("status_entrega").eq("wa_saida_id", out).single()).data?.status_entrega === "delivered");
  // 6. lembrete no horário configurado (2 h antes), sem duplicar, e botão Confirmar
  const br = (await admin.from("barbeiros").insert({ barbearia_id: A, nome: "Carlos", ativo: true }).select("id").single()).data!;
  const sv = (await admin.from("servicos").insert({ barbearia_id: A, nome: "Corte", preco: 40, duracao: 30 }).select("id").single()).data!;
  const ini = new Date(Date.now() + 90 * 60_000);
  const local = new Intl.DateTimeFormat("sv-SE", { timeZone: FUSO, dateStyle: "short", timeStyle: "short" }).format(ini).replace(" ", "T");
  const { data: ag, error: eAg } = await admin.from("agendamentos").insert({ barbearia_id: A, barbeiro_id: br.id, servico_id: sv.id, cliente: "João Silva", cliente_whatsapp: tel,
    data_hora: local, inicio: ini.toISOString(), fim: new Date(ini.getTime() + 30 * 60_000).toISOString(), total: 40, status: "pendente" } as never).select("id").single();
  if (eAg) throw eAg;
  const e0 = enviados.length;
  await wa.enviarLembretes();
  await wa.enviarLembretes();
  const lembretes = enviados.slice(e0).filter((e) => e.body["type"] === "template");
  ok("Lembrete enviado 2 h antes, uma vez só", lembretes.length === 1, `${lembretes.length}`);
  const lem = (await admin.from("lembretes").select("wa_message_id").eq("agendamento_id", (ag as { id: string }).id).single()).data!;
  await receber({ entry: [{ changes: [{ field: "messages", value: { metadata: { phone_number_id: pnA }, messages: [{ id: `wamid.btn${Date.now()}`, from: tel, type: "button", button: { payload: "Confirmar", text: "Confirmar" }, context: { id: lem.wa_message_id } }] } }] }] });
  ok("Botão Confirmar confirma o horário", (await admin.from("agendamentos").select("status").eq("id", (ag as { id: string }).id).single()).data?.status === "confirmado");
  void agoraNoFuso; void somarDias;
} finally {
  for (const id of ids) await admin.from("barbearias").delete().eq("id", id);
}
console.log(falhas ? `\n${falhas} falha(s)` : "\nTodos os critérios passaram.");
process.exit(falhas ? 1 : 0);
