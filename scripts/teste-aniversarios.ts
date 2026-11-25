import { createClient } from "@supabase/supabase-js";
import { strict as assert } from "node:assert";
const url = process.env["SUPABASE_URL"], key = process.env["SUPABASE_SERVICE_ROLE_KEY"], pub = process.env["SUPABASE_PUBLISHABLE_KEY"] ?? process.env["SUPABASE_ANON_KEY"];
if (!url || !key || !pub) throw new Error("Credenciais de teste indisponíveis");
const client = (k: string) => createClient(url, k, { auth: { persistSession: false }, global: { fetch: (i, init) => { const h = new Headers(init?.headers); if (k.startsWith("sb_") && h.get("Authorization") === `Bearer ${k}`) h.delete("Authorization"); h.set("apikey", k); return fetch(i, { ...init, headers: h }); } } });
const admin = client(key);
const must = <T>(r: { data: T; error: unknown }) => { if (r.error) throw r.error; return r.data; };
const users: string[] = [], shops: string[] = [];
const SEG = "x".repeat(40);
try {
  const mk = async (n: string) => {
    const email = `aniv-${n}-${Date.now()}@barbrix.test`, password = crypto.randomUUID();
    const u = must(await admin.auth.admin.createUser({ email, password, email_confirm: true })); users.push(u.user!.id);
    const b = must(await admin.from("barbearias").insert({ owner_id: u.user!.id, nome: `Aniv ${n}`, slug: `aniv-${n}-${Date.now()}` }).select("id,fuso").single()); shops.push(b.id);
    must(await admin.from("assinaturas").upsert({ barbearia_id: b.id, plano: "trial", status: "trialing", trial_ends_at: new Date(Date.now() + 864e5).toISOString() }, { onConflict: "barbearia_id" }));
    const c = client(pub); must(await c.auth.signInWithPassword({ email, password }));
    return { b, c };
  };
  const A = await mk("a"), B = await mk("b");
  const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: A.b.fuso }).format(new Date());
  const [, mm, dd] = hoje.split("-").map(Number) as [number, number, number];
  const cli = must(await admin.from("clientes").insert([
    { barbearia_id: A.b.id, nome: "Hoje Cliente", whatsapp: "85999990001", aniversario: `1990-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}` },
    { barbearia_id: A.b.id, nome: "Sem Data", whatsapp: "85999990002" },
  ]).select("id,whatsapp,aniversario_origem"));
  assert.equal(cli[0]!.aniversario_origem, "equipe"); console.log("OK data digitada pela equipe marca origem equipe");
  const r = must(await A.c.rpc("aniversariantes", { _periodo: "hoje" })) as { lista: { nome: string; dias: number }[]; total: number; com_aniversario: number };
  assert.equal(r.lista.length, 1); assert.equal(r.lista[0]!.dias, 0); assert.equal(r.total, 2); assert.equal(r.com_aniversario, 1); console.log("OK aniversariante de hoje (data com ano) e cobertura 1/2");
  const rb = must(await B.c.rpc("aniversariantes", { _periodo: "mes" })) as { lista: unknown[] };
  assert.equal(rb.lista.length, 0); console.log("OK outro estabelecimento não vê");
  assert.ok((await client(pub).rpc("aniversariantes", { _periodo: "mes" })).data == null); console.log("OK anônimo não vê");
  // token assinado de um agendamento futuro
  const bb = must(await admin.from("barbeiros").insert({ barbearia_id: A.b.id, nome: "P" }).select("id").single());
  const s = must(await admin.from("servicos").insert({ barbearia_id: A.b.id, nome: "Corte", duracao: 30, preco: 50 }).select("id").single());
  const ini = new Date(Date.now() + 3 * 864e5); ini.setUTCSeconds(0, 0);
  const mkAg = async (tel: string) => must(await admin.from("agendamentos").insert({ barbearia_id: A.b.id, barbeiro_id: bb.id, servico_id: s.id, cliente: "x", cliente_whatsapp: tel, status: "pendente", total: 50, inicio: ini.toISOString(), fim: new Date(+ini + 18e5).toISOString(), data_hora: ini.toISOString().slice(0, 16) }).select("id").single());
  const ag2 = await mkAg(cli[1]!.whatsapp);
  const tok = must(await admin.rpc("gerar_token_agendamento", { _id: ag2.id, _segredo: SEG } as never)) as string;
  assert.equal(must(await admin.rpc("aniversario_pendente_por_token", { _token: tok, _segredo: SEG })), true); console.log("OK cliente sem data: página pergunta");
  must(await admin.from("barbearias").update({ aniversario_publico: false }).eq("id", A.b.id));
  assert.equal(must(await admin.rpc("aniversario_pendente_por_token", { _token: tok, _segredo: SEG })), false); console.log("OK opção desligada: página não pergunta");
  assert.ok((await admin.rpc("aniversario_por_token", { _token: tok, _segredo: SEG, _dia: 15, _mes: 3 })).error); console.log("OK opção desligada: servidor recusa a data");
  assert.ok((await client(pub).rpc("aniversario_pendente_por_token", { _token: tok, _segredo: SEG })).error); console.log("OK anônimo não consulta");
  must(await admin.from("barbearias").update({ aniversario_publico: true }).eq("id", A.b.id));
  assert.ok((await admin.rpc("aniversario_por_token", { _token: tok, _segredo: SEG, _dia: 31, _mes: 4 })).error); console.log("OK data inválida recusada");
  assert.equal(must(await admin.rpc("aniversario_por_token", { _token: tok, _segredo: SEG, _dia: 15, _mes: 3 })), true);
  assert.equal(must(await admin.rpc("aniversario_por_token", { _token: tok, _segredo: SEG, _dia: 20, _mes: 8 })), false);
  let c2 = must(await admin.from("clientes").select("aniversario,aniversario_origem").eq("id", cli[1]!.id).single());
  assert.equal(c2.aniversario, "2000-03-15"); assert.equal(c2.aniversario_origem, "cliente"); console.log("OK página grava só se vazio e marca origem cliente");
  assert.equal(must(await admin.rpc("aniversario_pendente_por_token", { _token: tok, _segredo: SEG })), false); console.log("OK já tem data: não pergunta de novo");
  assert.ok((await admin.rpc("aniversario_por_token", { _token: tok.slice(0, -2) + "00", _segredo: SEG, _dia: 1, _mes: 1 })).error); console.log("OK link adulterado recusado");
  assert.ok((await A.c.rpc("aniversario_por_token", { _token: tok, _segredo: SEG, _dia: 1, _mes: 1 })).error); console.log("OK navegador não chama direto");
  assert.equal(must(await admin.rpc("ia_definir_aniversario", { _barbearia_id: A.b.id, _telefone: cli[1]!.whatsapp, _dia: 20, _mes: 8 })), true);
  c2 = must(await admin.from("clientes").select("aniversario,aniversario_origem").eq("id", cli[1]!.id).single());
  assert.equal(c2.aniversario, "2000-08-20"); assert.equal(c2.aniversario_origem, "whatsapp"); console.log("OK WhatsApp corrige a data");
  assert.equal(must(await admin.rpc("ia_definir_aniversario", { _barbearia_id: B.b.id, _telefone: cli[1]!.whatsapp, _dia: 1, _mes: 1 })), false); console.log("OK WhatsApp de outro estabelecimento não altera");
} finally {
  for (const id of shops) await admin.from("barbearias").delete().eq("id", id);
  for (const id of users) await admin.auth.admin.deleteUser(id);
}
