import { createClient } from "@supabase/supabase-js";
import { strict as assert } from "node:assert";
const url = process.env["SUPABASE_URL"], key = process.env["SUPABASE_SERVICE_ROLE_KEY"], pub = process.env["SUPABASE_PUBLISHABLE_KEY"] ?? process.env["SUPABASE_ANON_KEY"];
if (!url || !key || !pub) throw new Error("Credenciais de teste indisponíveis");
const client = (k: string) => createClient(url, k, { auth: { persistSession: false }, global: { fetch: (i, init) => { const h = new Headers(init?.headers); if (k.startsWith("sb_") && h.get("Authorization") === `Bearer ${k}`) h.delete("Authorization"); h.set("apikey", k); return fetch(i, { ...init, headers: h }); } } });
const admin = client(key);
const must = <T>(r: { data: T; error: unknown }) => { if (r.error) throw r.error; return r.data; };
const users: string[] = [], shops: string[] = [], arquivos: string[] = [];
const SEG = "x".repeat(40);
try {
  const mk = async (n: string) => {
    const email = `foto-${n}-${Date.now()}@barbrix.test`, password = crypto.randomUUID();
    const u = must(await admin.auth.admin.createUser({ email, password, email_confirm: true })); users.push(u.user!.id);
    const b = must(await admin.from("barbearias").insert({ owner_id: u.user!.id, nome: `Foto ${n}`, slug: `foto-${n}-${Date.now()}` }).select("id").single()); shops.push(b.id);
    must(await admin.from("assinaturas").upsert({ barbearia_id: b.id, plano: "trial", status: "trialing", trial_ends_at: new Date(Date.now() + 864e5).toISOString() }, { onConflict: "barbearia_id" }));
    const c = client(pub); must(await c.auth.signInWithPassword({ email, password }));
    return { b, c };
  };
  const A = await mk("a"), B = await mk("b");
  const cli = must(await admin.from("clientes").insert({ barbearia_id: A.b.id, nome: "Foto Cliente", whatsapp: "85999990011" }).select("id,whatsapp").single());
  const bb = must(await admin.from("barbeiros").insert({ barbearia_id: A.b.id, nome: "P" }).select("id").single());
  const s = must(await admin.from("servicos").insert({ barbearia_id: A.b.id, nome: "Corte", duracao: 30, preco: 50 }).select("id").single());
  const ini = new Date(Date.now() + 3 * 864e5); ini.setUTCSeconds(0, 0);
  const ag = must(await admin.from("agendamentos").insert({ barbearia_id: A.b.id, barbeiro_id: bb.id, servico_id: s.id, cliente: "x", cliente_whatsapp: cli.whatsapp, status: "pendente", total: 50, inicio: ini.toISOString(), fim: new Date(+ini + 18e5).toISOString(), data_hora: ini.toISOString().slice(0, 16) }).select("id").single());
  const tok = must(await admin.rpc("gerar_token_agendamento", { _id: ag.id, _segredo: SEG } as never)) as string;
  const caminho = `${A.b.id}/${cli.id}/teste.png`; arquivos.push(caminho);
  must(await admin.storage.from("clientes-fotos").upload(caminho, new Uint8Array([137, 80, 78, 71]), { contentType: "image/png" }));

  assert.ok((await admin.rpc("foto_cliente_por_token", { _token: tok.slice(0, -2) + "00", _segredo: SEG, _caminho: caminho })).error); console.log("OK link adulterado recusado");
  assert.ok((await admin.rpc("foto_cliente_por_token", { _token: tok, _segredo: SEG, _caminho: `${B.b.id}/${cli.id}/x.png` })).error); console.log("OK caminho de outro estabelecimento recusado");
  assert.ok((await A.c.rpc("foto_cliente_por_token", { _token: tok, _segredo: SEG, _caminho: caminho })).error); console.log("OK navegador não chama direto");
  must(await admin.from("barbearias").update({ foto_cliente_publica: false }).eq("id", A.b.id));
  assert.ok((await admin.rpc("foto_cliente_por_token", { _token: tok, _segredo: SEG, _caminho: caminho })).error); console.log("OK opção desligada recusa");
  must(await admin.from("barbearias").update({ foto_cliente_publica: true }).eq("id", A.b.id));
  must(await admin.rpc("foto_cliente_por_token", { _token: tok, _segredo: SEG, _caminho: caminho }));
  const c = must(await admin.from("clientes").select("foto").eq("id", cli.id).single());
  assert.equal(c.foto, caminho); console.log("OK foto gravada pelo link do agendamento");
  assert.ok((await A.c.storage.from("clientes-fotos").createSignedUrl(caminho, 60)).data?.signedUrl); console.log("OK equipe do estabelecimento vê a foto");
  assert.ok(!(await B.c.storage.from("clientes-fotos").createSignedUrl(caminho, 60)).data?.signedUrl); console.log("OK outro estabelecimento não vê");
  assert.ok(!(await client(pub).storage.from("clientes-fotos").createSignedUrl(caminho, 60)).data?.signedUrl); console.log("OK anônimo não vê");
} finally {
  if (arquivos.length) await admin.storage.from("clientes-fotos").remove(arquivos);
  for (const id of shops) await admin.from("barbearias").delete().eq("id", id);
  for (const id of users) await admin.auth.admin.deleteUser(id);
}
