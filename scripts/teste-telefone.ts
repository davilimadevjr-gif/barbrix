/**
 * Aceite da padronização de telefones (Meta simulada; faz chamadas reais à IA).
 * Uso: bun scripts/teste-telefone.ts — cria 1 barbearia de teste e apaga no fim.
 */
import { createClient } from "@supabase/supabase-js";
import { formatarTelefone, telefoneCanonico, telefoneValido } from "../src/lib/telefone";
process.env["WHATSAPP_CRYPTO_KEY"] ??= crypto.randomUUID() + crypto.randomUUID();
const wa = await import("../src/lib/whatsapp.server");

const enviados: string[] = [];
const fetchReal = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input);
  if (!url.startsWith("https://graph.facebook.com/")) return fetchReal(input, init);
  if (url.endsWith("/messages")) { enviados.push(JSON.parse(String(init?.body)).to); return Response.json({ messages: [{ id: `wamid.out${Date.now()}${enviados.length}` }] }); }
  if (url.endsWith("/message_templates")) return Response.json({ data: [] });
  return Response.json({});
}) as typeof fetch;

const admin = createClient(process.env["SUPABASE_URL"]!, process.env["SUPABASE_SERVICE_ROLE_KEY"]!, { auth: { persistSession: false } });
let falhas = 0;
const ok = (n: string, p: boolean, x = "") => { if (!p) falhas++; console.log(`${p ? "OK   " : "FALHA"} ${n}${x ? " — " + x : ""}`); };
const db = async (t: string) => (await admin.rpc("telefone_canonico" as never, { _tel: t } as never)).data as unknown as string;

// 1. regras da chave (banco e espelho do front dão o mesmo resultado)
ok("558599683515 e 5585999683515 geram a mesma chave", (await db("558599683515")) === (await db("5585999683515")) && (await db("558599683515")) === "5585999683515");
ok("Fixo 558532221234 não ganha o 9", (await db("558532221234")) === "558532221234");
ok("Estrangeiro (+1 415…, 44 79…) não é alterado", (await db("+14155551234")) === "14155551234" && (await db("447911123456")) === "447911123456");
ok("Sem DDI ganha 55: (85) 9968-3515", (await db("(85) 9968-3515")) === "5585999683515");
const amostra = ["558599683515", "5585999683515", "558532221234", "+14155551234", "447911123456", "(85) 99968-3515", "8532221234", "123", "", "550099999999", "0085999683515"];
let iguais = true;
for (const t of amostra) {
  const v = (await admin.rpc("telefone_valido" as never, { _tel: t } as never)).data as unknown as boolean;
  if ((await db(t)) !== telefoneCanonico(t) || v !== telefoneValido(t)) { iguais = false; console.log("  divergiu:", t); }
}
ok("Front e banco normalizam e validam igual", iguais);
ok("Inválidos são rejeitados (123, DDD 00)", !telefoneValido("123") && !telefoneValido("550099999999"));
ok("Exibição (85) 99968-3515", formatarTelefone("558599683515") === "(85) 99968-3515" && formatarTelefone("558532221234") === "(85) 3222-1234");

const ids: string[] = [];
try {
  const pn = `8${Date.now()}`;
  const slug = `teste-tel-${Date.now()}`;
  const { data: b, error } = await admin.from("barbearias").insert({ nome: "Barbearia Tel", slug, fuso: "America/Fortaleza" }).select("id").single();
  if (error) throw error;
  const B = b!.id as string; ids.push(B);
  await admin.from("assinaturas").update({ plano: "pro", status: "active", current_period_end: new Date(Date.now() + 30 * 864e5).toISOString() }).eq("barbearia_id", B);
  await admin.from("ia_config").insert({ barbearia_id: B, ativo: true });
  await admin.from("whatsapp_config").insert({ barbearia_id: B, phone_number_id: pn, waba_id: `w${pn}`, token_cifrado: await wa.cifrar("token-falso"), lembrete_horas: [24, 2] });

  // 2. cliente cadastrado com o 9; unicidade
  const { error: e1 } = await admin.from("clientes").insert({ barbearia_id: B, nome: "Davi", whatsapp: "(85) 99968-3515" });
  const { error: e2 } = await admin.from("clientes").insert({ barbearia_id: B, nome: "Davi 2", whatsapp: "558599683515" });
  ok("Cliente gravado na forma canônica", !e1 && (await admin.from("clientes").select("whatsapp").eq("barbearia_id", B).single()).data?.whatsapp === "5585999683515");
  ok("Mesmo telefone sem o 9 não cria cliente duplicado", e2?.code === "23505");
  const { error: e3 } = await admin.from("clientes").insert({ barbearia_id: B, nome: "X", whatsapp: "123" });
  ok("Telefone inválido é recusado com mensagem clara", !!e3 && /Telefone inválido/.test(e3.message));

  // 3. WhatsApp manda wa_id sem o 9
  const waSem9 = "558599683515";
  const p = { entry: [{ changes: [{ field: "messages", value: { metadata: { phone_number_id: pn }, messages: [{ id: `wamid.in${Date.now()}`, from: waSem9, type: "text", text: { body: "Oi, quais horários vocês têm amanhã?" } }] } }] }] };
  for (const i of await wa.guardarEventos(p as never)) await wa.processarEvento(i);
  const convs = (await admin.from("conversas").select("id, telefone, wa_id").eq("barbearia_id", B)).data ?? [];
  ok("Mensagem sem o 9 cai na conversa com o 9", convs.length === 1 && convs[0]!.telefone === "5585999683515", JSON.stringify(convs));
  ok("wa_id original fica guardado na conversa", convs[0]?.wa_id === waSem9);
  const { count: nCli } = await admin.from("clientes").select("*", { count: "exact", head: true }).eq("barbearia_id", B).eq("whatsapp", convs[0]?.telefone ?? "-");
  ok("Conversa casa com o cliente cadastrado com o 9", nCli === 1);
  ok("Respostas vão para o wa_id original", enviados.length > 0 && enviados.every((t) => t === waSem9), enviados.join(","));
  const meus = (await admin.rpc("ia_meus_agendamentos", { _barbearia_id: B, _telefone: "+" + waSem9 })).data;
  ok("'Meus agendamentos' aceita a forma sem o 9", meus !== null);

  // 4. limites por telefone contam as duas formas como uma só
  await admin.from("barbearias").update({ limite_tentativas_hora: 2 }).eq("id", B);
  const tentar = (tel: string, ip: string) => admin.rpc("criar_agendamento", { _slug: slug, _barbeiro_id: null as never, _servico_id: null as never, _produto_id: null as never,
    _data_hora: "2030-01-01T10:00", _cliente: "X", _whatsapp: tel, _chave_ip: ip, _segredo: "s" });
  await tentar("5585999683515", `ip1-${pn}`);
  await tentar("558599683515", `ip2-${pn}`);
  const r3 = (await tentar("(85) 9968-3515", `ip3-${pn}`)).data as { codigo?: string } | null;
  ok("Limite por telefone soma as formas com e sem o 9", r3?.codigo === "limite", JSON.stringify(r3));
} finally {
  for (const id of ids) {
    await admin.from("tentativas_agendamento").delete().eq("barbearia_id", id);
    await admin.from("barbearias").delete().eq("id", id);
  }
}
console.log(falhas ? `\n${falhas} falha(s)` : "\nTodos os critérios passaram.");
process.exit(falhas ? 1 : 0);
