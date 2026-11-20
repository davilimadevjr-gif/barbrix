import { createClient } from "@supabase/supabase-js";
import { strict as assert } from "node:assert";

const url = process.env["SUPABASE_URL"];
const key = process.env["SUPABASE_SERVICE_ROLE_KEY"];
const pub = process.env["SUPABASE_PUBLISHABLE_KEY"] ?? process.env["SUPABASE_ANON_KEY"];
if (!url || !key || !pub) throw new Error("Credenciais de teste indisponíveis");
const client = (k: string) => createClient(url, k, { auth: { persistSession: false }, global: { fetch: (input, init) => { const h = new Headers(init?.headers); if (k.startsWith("sb_") && h.get("Authorization") === `Bearer ${k}`) h.delete("Authorization"); h.set("apikey", k); return fetch(input, { ...init, headers: h }); } } });
const admin = client(key);
const users: string[] = [];
const shops: string[] = [];
const must = <T>(r: { data: T; error: unknown }) => { if (r.error) throw r.error; return r.data; };
try {
  const email = `fidelidade-${Date.now()}@barbrix.test`, password = crypto.randomUUID();
  const u = must(await admin.auth.admin.createUser({ email, password, email_confirm: true }));
  if (!u.user) throw new Error("Usuário ausente"); users.push(u.user.id);
  const slug = `fid-${Date.now()}`;
  const b = must(await admin.from("barbearias").insert({ owner_id: u.user.id, nome: "Teste Fidelidade", slug }).select("id").single()); shops.push(b.id);
  must(await admin.from("assinaturas").upsert({ barbearia_id: b.id, plano: "trial", status: "trialing", trial_ends_at: new Date(Date.now() + 864e5).toISOString() }, { onConflict: "barbearia_id" }));
  const dono = client(pub); must(await dono.auth.signInWithPassword({ email, password }));
  assert.deepEqual(must(await dono.rpc("painel_fidelidade")), []); console.log("OK desativada não expõe pontos");
  must(await dono.rpc("configurar_fidelidade", { _ativa: true }));
  const shop = must(await admin.from("barbearias").select("fidelidade_inicio,fidelidade_ativa").eq("id", b.id).single());
  assert.equal(shop.fidelidade_ativa, true); assert.ok(shop.fidelidade_inicio); console.log("OK ativação persistida");
  const bb = must(await admin.from("barbeiros").insert({ barbearia_id: b.id, nome: "Teste" }).select("id").single());
  const s = must(await admin.from("servicos").insert({ barbearia_id: b.id, nome: "Corte", duracao: 30, preco: 50 }).select("id").single());
  const c = must(await admin.from("clientes").insert({ barbearia_id: b.id, nome: "Cliente teste", whatsapp: "85999991111" }).select("id,whatsapp").single());
  const start = Date.now() + 864e5;
  const rows = ["concluido", "concluido", "pendente", "confirmado", "cancelado", "falta"].map((status, i) => ({ barbearia_id: b.id, barbeiro_id: bb.id, servico_id: s.id, cliente: "Cliente teste", cliente_whatsapp: c.whatsapp, status, total: 50, inicio: new Date(start + i * 36e5).toISOString(), fim: new Date(start + i * 36e5 + 18e5).toISOString(), data_hora: new Date(start + i * 36e5).toISOString().slice(0, 16) }));
  must(await admin.from("agendamentos").insert(rows));
  const pontos = () => dono.rpc("painel_fidelidade").then(must);
  assert.equal(Number((await pontos())[0]?.pontos), 2); console.log("OK 1 ponto por concluído; pendente/confirmado/cancelado/falta não pontuam");
  must(await dono.rpc("configurar_fidelidade", { _ativa: false })); assert.deepEqual(await pontos(), []);
  must(await dono.rpc("configurar_fidelidade", { _ativa: true })); assert.equal(Number((await pontos())[0]?.pontos), 2); console.log("OK desativar/reativar preserva os pontos");
  const anon = client(pub); assert.ok((await anon.rpc("painel_fidelidade")).error); console.log("OK anônimo não consulta pontos");
  const otherEmail = `fid-other-${Date.now()}@barbrix.test`;
  const other = must(await admin.auth.admin.createUser({ email: otherEmail, password, email_confirm: true }));
  if (!other.user) throw new Error("Usuário ausente"); users.push(other.user.id);
  const outsider = client(pub); must(await outsider.auth.signInWithPassword({ email: otherEmail, password }));
  assert.deepEqual(must(await outsider.rpc("painel_fidelidade")), []); console.log("OK outro usuário não vê pontos do tenant");
  const catalogo = must(await anon.rpc("catalogo_publico", { _slug: slug }));
  assert.ok(catalogo); const serialized = JSON.stringify(catalogo); assert.ok(!serialized.includes(c.whatsapp)); assert.ok(!serialized.includes("cliente_id")); console.log("OK catálogo não expõe saldos ou telefones de clientes");
} finally {
  for (const id of shops) await admin.from("barbearias").delete().eq("id", id);
  for (const id of users) await admin.auth.admin.deleteUser(id);
}