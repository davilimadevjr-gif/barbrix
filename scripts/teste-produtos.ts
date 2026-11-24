/** Aceite de Produtos (estoque e lucro realizado). Uso: bun scripts/teste-produtos.ts */
import { createClient } from "@supabase/supabase-js";
const URL = process.env["SUPABASE_URL"]!, PUB = process.env["SUPABASE_PUBLISHABLE_KEY"] ?? process.env["SUPABASE_ANON_KEY"]!;
const admin = createClient(URL, process.env["SUPABASE_SERVICE_ROLE_KEY"]!, { auth: { persistSession: false } });
let falhas = 0;
const ok = (n: string, p: boolean, x = "") => { if (!p) falhas++; console.log(`${p ? "OK   " : "FALHA"} ${n}${x ? " — " + x : ""}`); };
const must = <T,>(r: { data: T; error: unknown }) => { if (r.error) throw r.error; return r.data; };
const senha = `Senha!${crypto.randomUUID()}`;
const usuario = async (tag: string) => {
  const email = `prod-${tag}-${Date.now()}@barbrix.test`;
  const u = must(await admin.auth.admin.createUser({ email, password: senha, email_confirm: true })) as { user: { id: string } };
  const c = createClient(URL, PUB, { auth: { persistSession: false } });
  must(await c.auth.signInWithPassword({ email, password: senha }));
  return { id: u.user.id, c };
};
const dono = await usuario("dono"), estranho = await usuario("x");
const b = must(await admin.from("barbearias").insert({ nome: "Teste Prod", slug: `teste-prod-${Date.now()}`, owner_id: dono.id }).select("id").single()) as { id: string };
const estoque = async (id: string) => (must(await admin.from("produtos").select("estoque").eq("id", id).single()) as { estoque: number }).estoque;
const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "America/Fortaleza" });
try {
  must(await admin.from("assinaturas").upsert({ barbearia_id: b.id, plano: "pro", status: "active", stripe_subscription_id: "sub_teste_prod" }, { onConflict: "barbearia_id" }));
  const [X, Y] = must(await admin.from("barbeiros").insert([{ barbearia_id: b.id, nome: "Xavier" }, { barbearia_id: b.id, nome: "Yuri" }]).select("id, nome").order("nome")) as { id: string }[];
  const p = must(await dono.c.from("produtos").insert({ barbearia_id: b.id, nome: "Pomada", preco: 35, preco_custo: 20, estoque: 50, barbeiro_responsavel_id: X!.id }).select("id").single()) as { id: string };
  const venda = (q: number, barb: string, c = dono.c) => c.rpc("registrar_venda_produto", { _barbearia_id: b.id, _produto_id: p.id, _quantidade: q, _barbeiro_id: barb, _cliente: "", _status: "pago", _forma: "pix" });
  ok("venda de 3 pelo Yuri", !(await venda(3, Y!.id)).error);
  ok("estoque baixou para 47", (await estoque(p.id)) === 47);
  ok("venda acima do estoque é recusada", !!(await venda(48, X!.id)).error && (await estoque(p.id)) === 47);
  ok("estranho não registra venda", !!(await venda(1, X!.id, estranho.c)).error);
  ok("estoque negativo bloqueado", !!(await dono.c.from("produtos").update({ estoque: -1 }).eq("id", p.id)).error);
  must(await dono.c.from("produtos").update({ preco: 50, preco_custo: 30 }).eq("id", p.id));
  ok("venda de 1 pelo Xavier com novo preço", !(await venda(1, X!.id)).error);
  const r = must(await dono.c.rpc("produtos_relatorio", { _barbearia_id: b.id, _inicio: hoje, _fim: hoje })) as { quantidade: number; faturamento: number; lucro: number; por_barbeiro: { id: string; lucro: number; vendas: number }[] };
  ok("4 unidades vendidas", Number(r.quantidade) === 4);
  ok("faturamento 3×35 + 50 = 155", Number(r.faturamento) === 155, String(r.faturamento));
  ok("lucro realizado usa preço/custo da venda: 45 + 20 = 65", Number(r.lucro) === 65, String(r.lucro));
  ok("Yuri lucro 45 em 1 venda", r.por_barbeiro.some((x) => x.id === Y!.id && Number(x.lucro) === 45 && Number(x.vendas) === 1));
  ok("estranho não vê relatório", (await estranho.c.rpc("produtos_relatorio", { _barbearia_id: b.id, _inicio: hoje, _fim: hoje })).data === null);
  const ped = must(await admin.from("pedidos").select("id").eq("barbearia_id", b.id).eq("total", 50).single()) as { id: string };
  must(await dono.c.from("pedidos").update({ status: "cancelado" }).eq("id", ped.id));
  ok("cancelar devolve estoque (46 → 47)", (await estoque(p.id)) === 47);
} finally {
  await admin.from("barbearias").delete().eq("id", b.id);
  for (const u of [dono, estranho]) await admin.auth.admin.deleteUser(u.id);
}
console.log(falhas ? `\n${falhas} falha(s)` : "\nTudo certo"); process.exit(falhas ? 1 : 0);
