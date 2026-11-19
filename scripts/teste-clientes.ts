/**
 * Aceite do Bloco 2 (clientes): recência, métricas, resumo, automações e opt-out.
 * Uso: bun scripts/teste-clientes.ts — cria 1 barbearia + 1 dono de teste e apaga no fim.
 */
import { createClient } from "@supabase/supabase-js";
import { montarTexto, ehOptout } from "../src/lib/automacoes";
const URL = process.env["SUPABASE_URL"]!;
const admin = createClient(URL, process.env["SUPABASE_SERVICE_ROLE_KEY"]!, { auth: { persistSession: false } });
let falhas = 0;
const ok = (n: string, p: boolean, x = "") => { if (!p) falhas++; console.log(`${p ? "OK   " : "FALHA"} ${n}${x ? " — " + x : ""}`); };
const must = <T,>(r: { data: T; error: unknown }) => { if (r.error) throw r.error; return r.data; };

const email = `teste-cli-${Date.now()}@barbrix.test`, senha = `Senha!${crypto.randomUUID()}`;
const u = must(await admin.auth.admin.createUser({ email, password: senha, email_confirm: true })) as { user: { id: string } };
const b = must(await admin.from("barbearias").insert({ nome: "Teste Clientes", slug: `teste-cli-${Date.now()}`, owner_id: u.user.id }).select("id").single()) as { id: string };
try {
  must(await admin.from("assinaturas").upsert({ barbearia_id: b.id, plano: "trial", status: "trialing", trial_ends_at: new Date(Date.now() + 7 * 864e5).toISOString() }, { onConflict: "barbearia_id" }));
  const bb = must(await admin.from("barbeiros").insert({ barbearia_id: b.id, nome: "Carlos" }).select("id").single()) as { id: string };
  const s = must(await admin.from("servicos").insert({ barbearia_id: b.id, nome: "Corte", duracao: 30, preco: 40 }).select("id").single()) as { id: string };
  const tels = { ana: "85999990001", bia: "85999990002", caio: "85999990003", dani: "85999990004" };
  const cl = must(await admin.from("clientes").insert([
    { barbearia_id: b.id, nome: "Ana Souza", whatsapp: tels.ana },
    { barbearia_id: b.id, nome: "Bia", whatsapp: tels.bia },
    { barbearia_id: b.id, nome: "Caio", whatsapp: tels.caio },
    { barbearia_id: b.id, nome: "Dani", whatsapp: tels.dani, aniversario: new Date().toLocaleDateString("en-CA", { timeZone: "America/Fortaleza" }).replace(/^\d{4}/, "1990") },
  ]).select("id, nome, whatsapp")) as { id: string; nome: string; whatsapp: string }[];
  const id = (n: string) => cl.find((c) => c.nome.startsWith(n))!.id;
  const ag = (tel: string, diasAtras: number, status: string, total = 40, h = 10) => {
    const ini = new Date(Date.now() - diasAtras * 864e5); ini.setUTCHours(h, 0, 0, 0);
    const fim = new Date(ini.getTime() + 30 * 6e4);
    const dh = new Date(ini.getTime() - 3 * 36e5).toISOString().slice(0, 16);
    return { barbearia_id: b.id, cliente: "x", cliente_whatsapp: tel, barbeiro_id: bb.id, servico_id: s.id, data_hora: dh, inicio: ini.toISOString(), fim: fim.toISOString(), status, total };
  };
  must(await admin.from("agendamentos").insert([
    ag(tels.ana, 50, "concluido", 40, 11), ag(tels.ana, 10, "concluido", 60, 12), ag(tels.ana, 5, "falta", 40, 13), ag(tels.ana, 3, "cancelado", 40, 14),
    ag(tels.bia, 45, "concluido", 40, 15),
    ag(tels.caio, 90, "concluido", 40, 16),
  ]));

  // métricas (como o dono)
  const dono = createClient(URL, process.env["SUPABASE_PUBLISHABLE_KEY"] ?? process.env["SUPABASE_ANON_KEY"]!, { auth: { persistSession: false } });
  must(await dono.auth.signInWithPassword({ email, password: senha }));
  const met = must(await dono.rpc("clientes_metricas" as never, { _barbearia_id: b.id } as never)) as unknown as Record<string, unknown>[];
  const M = (n: string) => met.find((m) => m["cliente_id"] === id(n))!;
  ok("Ana: 2 visitas (só concluídos), 10 dias, Ativo", M("Ana")["visitas"] === 2 && M("Ana")["dias_sem_vir"] === 10 && M("Ana")["status_recencia"] === "ativo", JSON.stringify(M("Ana")));
  ok("Ana: gasto R$100, ticket R$50, intervalo 40 dias", Number(M("Ana")["gasto"]) === 100 && Number(M("Ana")["ticket_medio"]) === 50 && Number(M("Ana")["intervalo_medio_dias"]) === 40);
  ok("Ana: 1 falta e 1 cancelamento; barbeiro preferido Carlos", M("Ana")["faltas"] === 1 && M("Ana")["cancelamentos"] === 1 && M("Ana")["barbeiro_preferido"] === "Carlos");
  ok("Bia (45 dias) Em risco; Caio (90) Inativo; Dani Sem visitas", M("Bia")["status_recencia"] === "em_risco" && M("Caio")["status_recencia"] === "inativo" && M("Dani")["status_recencia"] === "sem_visitas");
  must(await admin.from("barbearias").update({ recencia_ativo_dias: 50, recencia_risco_dias: 100 }).eq("id", b.id));
  const met2 = must(await dono.rpc("clientes_metricas" as never, { _barbearia_id: b.id } as never)) as unknown as Record<string, unknown>[];
  ok("Limites editáveis: com 50/100, Bia vira Ativo e Caio Em risco",
    met2.find((m) => m["cliente_id"] === id("Bia"))!["status_recencia"] === "ativo" && met2.find((m) => m["cliente_id"] === id("Caio"))!["status_recencia"] === "em_risco");
  must(await admin.from("barbearias").update({ recencia_ativo_dias: 30, recencia_risco_dias: 60 }).eq("id", b.id));
  const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "America/Fortaleza" });
  const ini = new Date(Date.now() - 29 * 864e5).toLocaleDateString("en-CA", { timeZone: "America/Fortaleza" });
  const res = must(await dono.rpc("clientes_resumo" as never, { _barbearia_id: b.id, _inicio: ini, _fim: hoje } as never)) as unknown as Record<string, number>;
  ok("Resumo 30 dias: 0 novos, 1 recorrente, taxa de falta 50%", res["novos"] === 0 && res["recorrentes"] === 1 && Number(res["taxa_falta"]) === 50, JSON.stringify(res));

  // automações
  must(await admin.from("automacoes").insert([
    { barbearia_id: b.id, tipo: "retorno", ativo: true, dias: 30, texto: "Faz {dias} dias, {nome}!", janela_inicio: 0, janela_fim: 24, intervalo_dias: 7 },
    { barbearia_id: b.id, tipo: "reativacao", ativo: true, dias: 60, texto: "Volta, {nome}", janela_inicio: 0, janela_fim: 24, intervalo_dias: 7 },
    { barbearia_id: b.id, tipo: "aniversario", ativo: true, dias: 0, texto: "Parabéns {nome}", janela_inicio: 0, janela_fim: 24, intervalo_dias: 7 },
  ]));
  const cands = () => admin.rpc("automacoes_candidatos" as never, { _limite: 1000 } as never).then((r) => ((r.data ?? []) as unknown as { barbearia_id: string; tipo: string; cliente_id: string }[]).filter((c) => c.barbearia_id === b.id));
  let c = await cands();
  const tipo = (n: string) => c.find((x) => x.cliente_id === id(n))?.tipo;
  ok("Bia (45 dias) recebe Retorno; Caio (90) Reativação; Dani Aniversário; Ana nada", tipo("Bia") === "retorno" && tipo("Caio") === "reativacao" && tipo("Dani") === "aniversario" && !tipo("Ana"), JSON.stringify(c.map((x) => x.tipo)));

  const r = must(await admin.rpc("cliente_optout" as never, { _barbearia_id: b.id, _telefone: "+5585999990002", _sair: true } as never));
  c = await cands();
  ok("PARAR: Bia sai da lista", r === 1 && !tipo("Bia"));
  ok("Palavras de descadastro reconhecidas", ehOptout("PARAR") && ehOptout(" parar. ") && !ehOptout("quero parar de pagar caro"));

  const { processarAutomacoes } = await import("../src/lib/automacoes.server");
  const enviados: string[] = [];
  const fake = { nome: "teste", pronto: async (id: string) => id === b.id, enviar: async (_b: string, tel: string, p: { texto: string }) => { enviados.push(`${tel}|${p.texto}`); return { ok: true, id: `m${enviados.length}` }; } };
  await processarAutomacoes(fake, 1000);
  ok("Envio pelo canal genérico: Caio e Dani", enviados.length === 2 && enviados.some((e) => e.includes("Volta, Caio")), enviados.join(" ; "));
  const hist = must(await admin.from("automacao_envios").select("status").eq("barbearia_id", b.id)) as { status: string }[];
  ok("Histórico registra 2 envios aceitos", hist.length === 2 && hist.every((h) => h.status === "aceita"));
  enviados.length = 0;
  await processarAutomacoes(fake, 1000);
  ok("Limite de 1 mensagem a cada N dias: rodar de novo não reenvia", enviados.length === 0);
  ok("Variáveis no texto", montarTexto("Oi {nome}, {dias} dias com {barbeiro}", { nome: "Ana Souza", dias: 31, barbeiro: null }) === "Oi Ana, 31 dias com a nossa equipe");

  // isolamento: outro usuário não vê métricas
  const ok2 = must(await admin.auth.admin.createUser({ email: `x${email}`, password: senha, email_confirm: true })) as { user: { id: string } };
  const outro = createClient(URL, process.env["SUPABASE_PUBLISHABLE_KEY"] ?? process.env["SUPABASE_ANON_KEY"]!, { auth: { persistSession: false } });
  await outro.auth.signInWithPassword({ email: `x${email}`, password: senha });
  const vaz = (await outro.rpc("clientes_metricas" as never, { _barbearia_id: b.id } as never)).data as unknown[] | null;
  const vazE = (await outro.from("automacao_envios").select("id").eq("barbearia_id", b.id)).data;
  ok("Outro dono não vê métricas nem envios", (vaz ?? []).length === 0 && (vazE ?? []).length === 0);
  await admin.auth.admin.deleteUser(ok2.user.id);
} finally {
  await admin.from("automacao_envios").delete().eq("barbearia_id", b.id);
  await admin.from("agendamentos").delete().eq("barbearia_id", b.id);
  await admin.from("barbearias").delete().eq("id", b.id);
  await admin.auth.admin.deleteUser(u.user.id);
}
console.log(falhas ? `\n${falhas} falha(s)` : "\nTudo certo");
process.exit(falhas ? 1 : 0);
