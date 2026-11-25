/** Aceite de assinaturas, pacotes e cartões presente. Uso: bun scripts/teste-clube.ts */
import { createClient } from "@supabase/supabase-js";
const URL = process.env["SUPABASE_URL"]!, PUB = process.env["SUPABASE_PUBLISHABLE_KEY"] ?? process.env["SUPABASE_ANON_KEY"]!;
const admin = createClient(URL, process.env["SUPABASE_SERVICE_ROLE_KEY"]!, { auth: { persistSession: false } });
let falhas = 0;
const ok = (n: string, p: boolean, x = "") => { if (!p) falhas++; console.log(`${p ? "OK   " : "FALHA"} ${n}${x ? " — " + x : ""}`); };
const must = <T,>(r: { data: T; error: unknown }) => { if (r.error) throw r.error; return r.data; };
const senha = `Senha!${crypto.randomUUID()}`;
const usuario = async (tag: string) => {
  const email = `clube-${tag}-${Date.now()}@barbrix.test`;
  const u = must(await admin.auth.admin.createUser({ email, password: senha, email_confirm: true })) as { user: { id: string } };
  const c = createClient(URL, PUB, { auth: { persistSession: false } });
  must(await c.auth.signInWithPassword({ email, password: senha }));
  return { id: u.user.id, c };
};
const dono = await usuario("dono"), estranho = await usuario("x");
const b = must(await admin.from("barbearias").insert({ nome: "Teste Clube", slug: `teste-clube-${Date.now()}`, owner_id: dono.id }).select("id").single()) as { id: string };
try {
  must(await admin.from("assinaturas").upsert({ barbearia_id: b.id, plano: "pro", status: "active", stripe_subscription_id: "sub_teste_clube" }, { onConflict: "barbearia_id" }));
  const s = must(await admin.from("servicos").insert({ barbearia_id: b.id, nome: "Corte", duracao: 30, preco: 50 }).select("id").single()) as { id: string };
  const p = must(await dono.c.from("clube_planos").insert({ barbearia_id: b.id, tipo: "pacote", nome: "4 cortes", preco: 160, duracao_dias: 90 }).select("id").single()) as { id: string };
  must(await dono.c.from("clube_plano_servicos").insert({ plano_id: p.id, barbearia_id: b.id, servico_id: s.id, quantidade: 2 }));
  const v = must(await dono.c.from("clube_vendas").insert({ barbearia_id: b.id, plano_id: p.id, cliente_nome: "Ana", preco: 1 }).select("id, preco, validade, inicio").single()) as { id: string; preco: number; validade: string; inicio: string };
  ok("preço vem do plano (160), não do navegador", Number(v.preco) === 160);
  ok("validade = início + 90 dias", (new Date(v.validade).getTime() - new Date(v.inicio).getTime()) / 864e5 === 90);
  const uso = () => dono.c.from("clube_usos").insert({ barbearia_id: b.id, venda_id: v.id, servico_id: s.id });
  ok("1º uso", !(await uso()).error); ok("2º uso", !(await uso()).error);
  ok("3º uso recusado (pacote de 2)", !!(await uso()).error);
  ok("estranho não vê vendas", ((await estranho.c.from("clube_vendas").select("id").eq("barbearia_id", b.id)).data ?? []).length === 0);
  ok("estranho não cria plano aqui", !!(await estranho.c.from("clube_planos").insert({ barbearia_id: b.id, tipo: "assinatura", nome: "Hack", preco: 0 })).error);
  ok("estranho não renova", !!(await estranho.c.rpc("renovar_clube_venda", { _venda: v.id, _forma: "" })).error);
  const rid = must(await dono.c.rpc("renovar_clube_venda", { _venda: v.id, _forma: "" })) as string;
  const r = must(await admin.from("clube_vendas").select("inicio, validade, renovacao_de").eq("id", rid).single()) as { inicio: string; validade: string; renovacao_de: string };
  ok("renovação começa no dia seguinte ao vencimento", (new Date(r.inicio).getTime() - new Date(v.validade).getTime()) / 864e5 === 1, r.inicio);
  ok("renovação dura 90 dias", (new Date(r.validade).getTime() - new Date(r.inicio).getTime()) / 864e5 === 90);
  ok("não renova duas vezes", !!(await dono.c.rpc("renovar_clube_venda", { _venda: v.id, _forma: "" })).error);
  await admin.from("clube_vendas").delete().eq("id", rid);
  const vv = must(await admin.from("clube_vendas").insert({ barbearia_id: b.id, plano_id: p.id, cliente_nome: "Bia", inicio: "2020-01-01" }).select("id").single()) as { id: string };
  const rid2 = must(await dono.c.rpc("renovar_clube_venda", { _venda: vv.id, _forma: "" })) as string;
  const r2 = must(await admin.from("clube_vendas").select("inicio").eq("id", rid2).single()) as { inicio: string };
  ok("vencida renova a partir de hoje", r2.inicio >= new Date(Date.now() - 864e5).toISOString().slice(0, 10), r2.inicio);
  const c = must(await dono.c.from("cartoes_presente").insert({ barbearia_id: b.id, presenteado: "João", valor: 100, saldo: 999 }).select("id, saldo").single()) as { id: string; saldo: number };
  ok("saldo inicial = valor (100)", Number(c.saldo) === 100);
  ok("resgate de 30", !(await dono.c.from("cartao_usos").insert({ barbearia_id: b.id, cartao_id: c.id, valor: 30 })).error);
  ok("resgate acima do saldo recusado", !!(await dono.c.from("cartao_usos").insert({ barbearia_id: b.id, cartao_id: c.id, valor: 80 })).error);
  await dono.c.from("cartoes_presente").update({ saldo: 5000 }).eq("id", c.id);
  const sal = (must(await admin.from("cartoes_presente").select("saldo").eq("id", c.id).single()) as { saldo: number }).saldo;
  ok("saldo não pode ser editado direto (70)", Number(sal) === 70, String(sal));
} finally {
  await admin.from("barbearias").delete().eq("id", b.id);
  for (const u of [dono, estranho]) await admin.auth.admin.deleteUser(u.id);
}
console.log(falhas ? `\n${falhas} falha(s)` : "\nTudo certo"); process.exit(falhas ? 1 : 0);
