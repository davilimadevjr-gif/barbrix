/** Aceite do Financeiro. Uso: bun scripts/teste-financeiro.ts (cria e apaga dados de teste). */
import { createClient } from "@supabase/supabase-js";
const URL = process.env["SUPABASE_URL"]!, PUB = process.env["SUPABASE_PUBLISHABLE_KEY"] ?? process.env["SUPABASE_ANON_KEY"]!;
const admin = createClient(URL, process.env["SUPABASE_SERVICE_ROLE_KEY"]!, { auth: { persistSession: false } });
let falhas = 0;
const ok = (n: string, p: boolean, x = "") => { if (!p) falhas++; console.log(`${p ? "OK   " : "FALHA"} ${n}${x ? " — " + x : ""}`); };
const must = <T,>(r: { data: T; error: unknown }) => { if (r.error) throw r.error; return r.data; };
const senha = `Senha!${crypto.randomUUID()}`;
const usuario = async (tag: string) => {
  const email = `fin-${tag}-${Date.now()}@barbrix.test`;
  const u = must(await admin.auth.admin.createUser({ email, password: senha, email_confirm: true })) as { user: { id: string } };
  const c = createClient(URL, PUB, { auth: { persistSession: false } });
  must(await c.auth.signInWithPassword({ email, password: senha }));
  return { id: u.user.id, c };
};
const dono = await usuario("dono"), barb = await usuario("barb"), estranho = await usuario("x");
const b = must(await admin.from("barbearias").insert({ nome: "Teste Fin", slug: `teste-fin-${Date.now()}`, owner_id: dono.id }).select("id").single()) as { id: string };
try {
  must(await admin.from("assinaturas").upsert({ barbearia_id: b.id, plano: "pro", status: "active", stripe_subscription_id: "sub_teste_fin" }, { onConflict: "barbearia_id" }));
  const [X, Y] = must(await admin.from("barbeiros").insert([{ barbearia_id: b.id, nome: "Xavier", user_id: barb.id }, { barbearia_id: b.id, nome: "Yuri" }]).select("id, nome").order("nome")) as { id: string }[];
  const s = must(await admin.from("servicos").insert({ barbearia_id: b.id, nome: "Corte", duracao: 30, preco: 50 }).select("id").single()) as { id: string };
  const p = must(await admin.from("produtos").insert({ barbearia_id: b.id, nome: "Pomada", preco: 30, estoque: 1 }).select("id").single()) as { id: string };
  const ag = (barbeiro: string, h: number, status: string, total: number, produto: string | null = null, forma: string | null = "pix") => {
    const ini = new Date(Date.now() - 864e5); ini.setUTCHours(h, 0, 0, 0);
    return { barbearia_id: b.id, cliente: "c", cliente_whatsapp: "85999990001", barbeiro_id: barbeiro, servico_id: s.id, produto_id: produto, data_hora: new Date(ini.getTime() - 3 * 36e5).toISOString().slice(0, 16), inicio: ini.toISOString(), fim: new Date(ini.getTime() + 18e5).toISOString(), status, total, forma_pagamento: forma };
  };
  must(await admin.from("agendamentos").insert([ag(X!.id, 12, "concluido", 80, p.id), ag(X!.id, 13, "concluido", 50), ag(Y!.id, 14, "concluido", 50, null, "dinheiro"), ag(Y!.id, 15, "cancelado", 50), ag(Y!.id, 16, "falta", 50)]));
  const ped = must(await admin.from("pedidos").insert({ barbearia_id: b.id, status: "pago", total: 60, forma_pagamento: "pix" }).select("id").single()) as { id: string };
  must(await admin.from("pedido_itens").insert({ pedido_id: ped.id, barbearia_id: b.id, produto_id: p.id, quantidade: 2, preco: 30 }));
  must(await admin.from("despesas").insert({ barbearia_id: b.id, data: new Date().toLocaleDateString("en-CA", { timeZone: "America/Fortaleza" }), valor: 40 }));
  const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "America/Fortaleza" });
  const ini = new Date(Date.now() - 6 * 864e5).toLocaleDateString("en-CA", { timeZone: "America/Fortaleza" });
  const rel = (c: typeof dono.c) => c.rpc("fin_relatorio" as never, { _barbearia_id: b.id, _inicio: ini, _fim: hoje } as never).then((r) => r.data as unknown as Record<string, any> | null);
  const r = (await rel(dono.c))!;
  const k = r["kpis"];
  ok("Serviços R$150 (sem o produto), loja R$90 (30 no agendamento + 60 pedido)", Number(k.faturamento_servicos) === 150 && Number(k.faturamento_loja) === 90, JSON.stringify(k));
  ok("3 atendimentos, 2 pedidos, 1 cancelamento, 1 falta, despesas R$40", k.atendimentos === 3 && k.pedidos === 2 && k.cancelamentos === 1 && k.faltas === 1 && Number(k.despesas) === 40);
  ok("Ranking: Xavier 1º por faturamento (R$130)", r["equipe"][0].nome === "Xavier" && Number(r["equipe"][0].faturamento) === 130);
  ok("Por pagamento: Pix R$190, Dinheiro R$50", Number(r["por_pagamento"].find((x: any) => x.forma === "pix").valor) === 190 && Number(r["por_pagamento"].find((x: any) => x.forma === "dinheiro").valor) === 50);
  ok("Pomada mais vendida (3) e com estoque baixo", r["loja"].mais_vendidos[0].quantidade === 3 && r["loja"].estoque_baixo.length === 1);
  const rb = (await rel(barb.c))!;
  ok("Barbeiro vê só os próprios números (2 atendimentos, sem despesas)", rb["kpis"].atendimentos === 2 && rb["equipe"].length === 1 && Number(rb["kpis"].despesas) === 0 && rb["dono"] === false);
  const rbx = (await barb.c.rpc("fin_relatorio" as never, { _barbearia_id: b.id, _inicio: ini, _fim: hoje, _barbeiro_id: Y!.id } as never)).data as any;
  ok("Barbeiro não consegue pedir números de outro barbeiro", rbx["kpis"].atendimentos === 2);
  ok("Outra conta não vê nada", (await rel(estranho.c)) === null && ((await estranho.c.from("despesas").select("id").eq("barbearia_id", b.id)).data ?? []).length === 0);
  must(await admin.from("assinaturas").update({ plano: "mensal" }).eq("barbearia_id", b.id));
  const rm = await rel(dono.c);
  ok("Plano Mensal: relatórios bloqueados", rm?.["bloqueado"] === true, JSON.stringify(rm).slice(0, 80));
} finally {
  await admin.from("agendamentos").delete().eq("barbearia_id", b.id);
  await admin.from("barbearias").delete().eq("id", b.id);
  for (const u of [dono, barb, estranho]) await admin.auth.admin.deleteUser(u.id);
}
console.log(falhas ? `\n${falhas} falha(s)` : "\nTudo certo");
process.exit(falhas ? 1 : 0);
