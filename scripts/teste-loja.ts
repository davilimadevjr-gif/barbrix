/** Aceite da loja pública (pedido real). Uso: bun scripts/teste-loja.ts */
import { createClient } from "@supabase/supabase-js";
const URL = process.env["SUPABASE_URL"]!, PUB = process.env["SUPABASE_PUBLISHABLE_KEY"] ?? process.env["SUPABASE_ANON_KEY"]!;
const admin = createClient(URL, process.env["SUPABASE_SERVICE_ROLE_KEY"]!, { auth: { persistSession: false } });
const anon = createClient(URL, PUB, { auth: { persistSession: false } });
let falhas = 0;
const ok = (n: string, p: boolean, x = "") => { if (!p) falhas++; console.log(`${p ? "OK   " : "FALHA"} ${n}${x ? " — " + x : ""}`); };
const must = <T,>(r: { data: T; error: unknown }) => { if (r.error) throw r.error; return r.data; };
const slug = `teste-loja-${Date.now()}`;
const mk = async (s: string) => must(await admin.from("barbearias").insert({ nome: "Loja Teste", slug: s }).select("id").single()) as { id: string };
const b = await mk(slug), outra = await mk(`${slug}-b`);
const est = async (id: string) => (must(await admin.from("produtos").select("estoque").eq("id", id).single()) as { estoque: number }).estoque;
try {
  for (const x of [b, outra]) must(await admin.from("assinaturas").upsert({ barbearia_id: x.id, plano: "mensal", status: "active", stripe_subscription_id: `sub_loja_${x.id}` }, { onConflict: "barbearia_id" }));
  const p = must(await admin.from("produtos").insert({ barbearia_id: b.id, nome: "Pomada", preco: 35, preco_custo: 20, estoque: 5 }).select("id").single()) as { id: string };
  const alheio = must(await admin.from("produtos").insert({ barbearia_id: outra.id, nome: "Óleo", preco: 10, estoque: 5 }).select("id").single()) as { id: string };
  const pedir = (itens: unknown, tel = "85999990001", ip = "ip1") => admin.rpc("pedido_publico", { _slug: slug, _itens: itens, _cliente: "Ana", _whatsapp: tel, _entrega: "retirar", _chave_ip: ip });
  const r = must(await pedir([{ produto_id: p.id, quantidade: 2, preco: 0.01 }])) as { ok: boolean; total: number; numero: number };
  ok("pedido criado com preço do banco (2×35 = 70)", r.ok && Number(r.total) === 70, JSON.stringify(r));
  ok("estoque reservado (5 → 3)", (await est(p.id)) === 3);
  const ped = must(await admin.from("pedidos").select("id, status, origem, etapa, lido").eq("barbearia_id", b.id).single()) as { id: string; status: string; origem: string; etapa: string; lido: boolean };
  ok("pedido entra como novo, pendente e não lido", ped.status === "pendente" && ped.origem === "loja" && ped.etapa === "novo" && !ped.lido);
  const r2 = must(await pedir([{ produto_id: p.id, quantidade: 4 }], "85999990002", "ip2")) as { ok: boolean };
  ok("estoque insuficiente recusa e nada é gravado", !r2.ok && (await est(p.id)) === 3);
  const r3 = must(await pedir([{ produto_id: alheio.id, quantidade: 1 }], "85999990003", "ip3")) as { ok: boolean };
  ok("produto de outro estabelecimento é recusado", !r3.ok && (await est(alheio.id)) === 5);
  ok("visitante não chama a função direto", !!(await anon.rpc("pedido_publico", { _slug: slug, _itens: [], _cliente: "x", _whatsapp: "1", _entrega: "retirar", _chave_ip: "x" })).error);
  must(await admin.from("pedidos").update({ status: "cancelado", etapa: null }).eq("id", ped.id));
  ok("cancelar devolve o estoque (3 → 5)", (await est(p.id)) === 5);
  const amanha = new Date(Date.now() + 86_400_000).toISOString(), ontem = new Date(Date.now() - 86_400_000).toISOString();
  must(await admin.from("produtos").update({ preco_promocional: 28, promocao_inicio: ontem, promocao_fim: amanha }).eq("id", p.id));
  const rp = (await pedir([{ produto_id: p.id, quantidade: 1 }], "85999990002", "ip2")).data as { ok: boolean; total: number };
  ok("promoção valendo cobra o preço promocional (28)", rp.ok && Number(rp.total) === 28, JSON.stringify(rp));
  must(await admin.from("produtos").update({ promocao_inicio: new Date(Date.now() - 3 * 86_400_000).toISOString(), promocao_fim: ontem }).eq("id", p.id));
  const rv = (await pedir([{ produto_id: p.id, quantidade: 1 }], "85999990003", "ip3")).data as { ok: boolean; total: number };
  ok("promoção vencida volta ao preço normal (35)", rv.ok && Number(rv.total) === 35, JSON.stringify(rv));
  const ruim = await admin.from("produtos").update({ preco_promocional: 40, promocao_fim: amanha }).eq("id", p.id);
  ok("promoção maior que o preço é recusada", !!ruim.error);
  const cat = (await anon.rpc("catalogo_publico", { _slug: slug })).data as { produtos: { id: string; mais_vendido: boolean; preco: number; preco_original: number }[] };
  const vp = cat.produtos.find((x) => x.id === p.id);
  ok("catálogo marca 'Mais vendido' pelas vendas reais", !!vp?.mais_vendido && Number(vp.preco_original) === 35);
} finally {
  for (const x of [b, outra]) {
    await admin.from("pedidos").delete().eq("barbearia_id", x.id);
    await admin.from("tentativas_agendamento").delete().eq("barbearia_id", x.id);
    await admin.from("produtos").delete().eq("barbearia_id", x.id);
    await admin.from("assinaturas").delete().eq("barbearia_id", x.id);
    await admin.from("barbearias").delete().eq("id", x.id);
  }
}
console.log(falhas ? `\n${falhas} falha(s)` : "\nTudo certo");
process.exit(falhas ? 1 : 0);
