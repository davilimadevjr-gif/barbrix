/**
 * Aceite dos lembretes programados por cliente e do histórico de pagamentos de comissão.
 * Uso: bun scripts/teste-lembretes-programados.ts — cria 1 barbearia + 1 dono de teste e apaga no fim.
 */
import { createClient } from "@supabase/supabase-js";
import { agoraParede, proximoLembrete } from "../src/lib/lembretes-programados";
const URL = process.env["SUPABASE_URL"]!;
const ANON = process.env["SUPABASE_PUBLISHABLE_KEY"] ?? process.env["SUPABASE_ANON_KEY"]!;
const admin = createClient(URL, process.env["SUPABASE_SERVICE_ROLE_KEY"]!, { auth: { persistSession: false } });
let falhas = 0;
const ok = (n: string, p: boolean, x = "") => { if (!p) falhas++; console.log(`${p ? "OK   " : "FALHA"} ${n}${x ? " — " + x : ""}`); };
const must = <T,>(r: { data: T; error: unknown }) => { if (r.error) throw r.error; return r.data; };
const FUSO = "America/Fortaleza";
const parede = (iso: string) => agoraParede(FUSO, new Date(iso));

const email = `teste-lp-${Date.now()}@barbrix.test`, senha = `Senha!${crypto.randomUUID()}`;
const u = must(await admin.auth.admin.createUser({ email, password: senha, email_confirm: true })) as { user: { id: string } };
const b = must(await admin.from("barbearias").insert({ nome: "Teste Lembretes", slug: `teste-lp-${Date.now()}`, owner_id: u.user.id }).select("id").single()) as { id: string };
const u2 = must(await admin.auth.admin.createUser({ email: `x${email}`, password: senha, email_confirm: true })) as { user: { id: string } };
const b2 = must(await admin.from("barbearias").insert({ nome: "Outra", slug: `teste-lp2-${Date.now()}`, owner_id: u2.user.id }).select("id").single()) as { id: string };
try {
  must(await admin.from("assinaturas").upsert({ barbearia_id: b.id, plano: "trial", status: "trialing", trial_ends_at: new Date(Date.now() + 7 * 864e5).toISOString() }, { onConflict: "barbearia_id" }));
  const agora = new Date().toISOString();
  const cl = must(await admin.from("clientes").insert([
    { barbearia_id: b.id, nome: "Ana Souza", whatsapp: "85999990011", consentimento_em: agora, optout: false },
    { barbearia_id: b.id, nome: "Bia", whatsapp: "85999990012", consentimento_em: agora, optout: true },
    { barbearia_id: b.id, nome: "Caio", whatsapp: "85999990013", consentimento_em: agora, optout: false },
    { barbearia_id: b.id, nome: "Dani", whatsapp: "85999990014", consentimento_em: agora, optout: false },
    { barbearia_id: b2.id, nome: "Eva", whatsapp: "85999990015", consentimento_em: agora, optout: false },
  ]).select("id, nome")) as { id: string; nome: string }[];
  const id = (n: string) => cl.find((c) => c.nome.startsWith(n))!.id;

  const dono = createClient(URL, ANON, { auth: { persistSession: false } });
  must(await dono.auth.signInWithPassword({ email, password: senha }));
  type L = { id: string; proximo_envio: string; ultimo_envio: string | null; criado_por: string | null };
  const novo = (cliente: string, x: Record<string, unknown>) => dono.from("lembretes_programados").insert({ barbearia_id: b.id, cliente_id: id(cliente), texto: "Oi {nome}, hora do corte com {barbeiro}", ...x } as never).select("id, proximo_envio, ultimo_envio, criado_por").single();
  const ler = async (lid: string) => must(await admin.from("lembretes_programados").select("id, proximo_envio, ultimo_envio, criado_por").eq("id", lid).single()) as unknown as L;

  const antes = agoraParede(FUSO);
  const ana = must(await novo("Ana", { frequencia: "semanal", dia_semana: 3, hora: "10:00" })) as unknown as L;
  ok("Semanal: próxima data do banco = prévia da tela", parede(ana.proximo_envio) === proximoLembrete("semanal", 3, null, "10:00", antes), `${parede(ana.proximo_envio)} x ${proximoLembrete("semanal", 3, null, "10:00", antes)}`);
  ok("Guarda quem criou", ana.criado_por === u.user.id);
  const dup = await novo("Ana", { frequencia: "mensal", dia_mes: 5, hora: "09:00" });
  ok("Só 1 lembrete ativo por cliente", dup.error?.code === "23505", JSON.stringify(dup.error));
  const bia = must(await novo("Bia", { frequencia: "mensal", dia_mes: 31, hora: "09:30" })) as unknown as L;
  ok("Mensal dia 31: banco = prévia (último dia nos meses curtos)", parede(bia.proximo_envio) === proximoLembrete("mensal", null, 31, "09:30", antes), parede(bia.proximo_envio));
  const caio = must(await novo("Caio", { frequencia: "semanal", dia_semana: 1, hora: "08:00" })) as unknown as L;
  const dani = must(await novo("Dani", { frequencia: "quinzenal", dia_semana: 2, hora: "15:00" })) as unknown as L;
  const semDia = await novo("Dani", { frequencia: "semanal", hora: "10:00", ativo: false });
  ok("Semanal exige dia da semana", !!semDia.error);
  const alheio = await dono.from("lembretes_programados").insert({ barbearia_id: b.id, cliente_id: id("Eva"), frequencia: "mensal", dia_mes: 1, texto: "x" } as never);
  ok("Não aceita cliente de outro estabelecimento", !!alheio.error);

  const vencer = (lid: string, minAtras: number) => admin.from("lembretes_programados").update({ proximo_envio: new Date(Date.now() - minAtras * 6e4).toISOString() }).eq("id", lid);
  const daniVenc = new Date(Date.now() - 6e4).toISOString();
  must(await vencer(ana.id, 1)); must(await vencer(bia.id, 1)); must(await vencer(caio.id, 13 * 60));
  must(await admin.from("lembretes_programados").update({ proximo_envio: daniVenc }).eq("id", dani.id));

  const { processarLembretesProgramados } = await import("../src/lib/automacoes.server");
  const enviados: string[] = [];
  const canal = (pronto: boolean) => ({ nome: "teste", pronto: async (x: string) => pronto && x === b.id, enviar: async (_b: string, tel: string, p: { texto: string }) => { enviados.push(`${tel}|${p.texto}`); return { ok: true, id: `m${enviados.length}` }; } });
  await processarLembretesProgramados(canal(true), 1000);
  ok("Envia para Ana e Dani; pula Bia (PARAR) e Caio (atrasado +12 h)", enviados.length === 2 && enviados.some((e) => e.includes("Oi Ana, hora do corte com a nossa equipe")) && enviados.some((e) => e.includes("Oi Dani")), enviados.join(" ; "));
  const [a2, b2l, c2, d2] = [await ler(ana.id), await ler(bia.id), await ler(caio.id), await ler(dani.id)];
  ok("Todos avançam para uma data futura", [a2, b2l, c2, d2].every((l) => Date.parse(l.proximo_envio) > Date.now()));
  ok("Último envio só em quem recebeu", !!a2.ultimo_envio && !!d2.ultimo_envio && !b2l.ultimo_envio && !c2.ultimo_envio);
  ok("Quinzenal: próximo = vencimento + 14 dias", Math.abs(Date.parse(d2.proximo_envio) - Date.parse(daniVenc) - 14 * 864e5) < 1000, d2.proximo_envio);
  const hist = must(await admin.from("automacao_envios").select("tipo, status").eq("barbearia_id", b.id)) as { tipo: string; status: string }[];
  ok("Histórico: 2 envios do tipo lembrete programado", hist.length === 2 && hist.every((h) => h.tipo === "lembrete_programado" && h.status === "aceita"));

  enviados.length = 0;
  await processarLembretesProgramados(canal(true), 1000);
  ok("Rodar de novo não reenvia", enviados.length === 0);

  must(await vencer(ana.id, 1));
  await processarLembretesProgramados(canal(false), 1000);
  ok("WhatsApp fora do ar: não envia e mantém vencido para tentar de novo", enviados.length === 0 && Date.parse((await ler(ana.id)).proximo_envio) <= Date.now());
  must(await dono.from("lembretes_programados").update({ ativo: false } as never).eq("id", ana.id));
  await processarLembretesProgramados(canal(true), 1000);
  ok("Pausado não envia", enviados.length === 0);
  must(await dono.from("lembretes_programados").update({ ativo: true } as never).eq("id", ana.id));
  ok("Reativar recalcula a próxima data", Date.parse((await ler(ana.id)).proximo_envio) > Date.now());

  const outro = createClient(URL, ANON, { auth: { persistSession: false } });
  must(await outro.auth.signInWithPassword({ email: `x${email}`, password: senha }));
  const vis = (await outro.from("lembretes_programados").select("id").eq("barbearia_id", b.id)).data ?? [];
  const inv = await outro.from("lembretes_programados").insert({ barbearia_id: b.id, cliente_id: id("Caio"), frequencia: "mensal", dia_mes: 1, texto: "x", ativo: false } as never);
  const pau = await outro.from("lembretes_programados").update({ ativo: false } as never).eq("id", dani.id).select("id");
  ok("Outro dono não vê, não cria e não pausa lembretes", vis.length === 0 && !!inv.error && (pau.data ?? []).length === 0);
  const rpc = await outro.rpc("lembretes_programados_candidatos" as never, { _limite: 10 } as never);
  ok("Lista de vencidos é só do servidor", !!rpc.error);

  // comissões: série por dia e histórico de pagamentos
  const bb = must(await admin.from("barbeiros").insert({ barbearia_id: b.id, nome: "Carlos", comissao_percentual: 50 }).select("id").single()) as { id: string };
  const s = must(await admin.from("servicos").insert({ barbearia_id: b.id, nome: "Corte", duracao: 30, preco: 40 }).select("id").single()) as { id: string };
  const ini = new Date(Date.now() - 2 * 36e5); const fim = new Date(ini.getTime() + 30 * 6e4);
  must(await admin.from("agendamentos").insert({ barbearia_id: b.id, cliente: "Ana", cliente_whatsapp: "85999990011", barbeiro_id: bb.id, servico_id: s.id,
    data_hora: new Date(ini.getTime() - 3 * 36e5).toISOString().slice(0, 16), inicio: ini.toISOString(), fim: fim.toISOString(), status: "concluido", total: 40, forma_pagamento: "pix" } as never));
  const dia = ini.toLocaleDateString("en-CA", { timeZone: FUSO });
  type Rel = { resumo: Record<string, number>; serie: { dia: string; gerado: number; comissao: number }[]; pagamentos: { valor: number; quantidade: number; barbeiro: string }[] };
  const rel = async (c = dono) => (await c.rpc("comissoes_relatorio" as never, { _barbearia_id: b.id, _inicio: dia, _fim: dia } as never)).data as unknown as Rel | null;
  let r = (await rel())!;
  ok("Corte de R$40 a 50%: série do dia com R$40 gerados e R$20 de comissão", r.serie.length === 1 && r.serie[0]!.dia === dia && Number(r.serie[0]!.gerado) === 40 && Number(r.serie[0]!.comissao) === 20, JSON.stringify(r.serie));
  ok("Antes de pagar: R$20 a pagar e nenhum pagamento", Number(r.resumo["a_pagar"]) === 20 && r.pagamentos.length === 0);
  const pg = (await dono.rpc("pagar_comissoes" as never, { _barbearia_id: b.id, _barbeiro_id: bb.id, _inicio: dia, _fim: dia } as never)).data as unknown as { ok: boolean; valor: number };
  r = (await rel())!;
  ok("Marcar como pago registra o pagamento de R$20", pg.ok && Number(pg.valor) === 20 && r.pagamentos.length === 1 && Number(r.pagamentos[0]!.valor) === 20 && r.pagamentos[0]!.quantidade === 1 && r.pagamentos[0]!.barbeiro === "Carlos" && Number(r.resumo["a_pagar"]) === 0);
  await dono.rpc("pagar_comissoes" as never, { _barbearia_id: b.id, _barbeiro_id: bb.id, _inicio: dia, _fim: dia } as never);
  ok("Pagar de novo sem nada pendente não cria registro", ((await rel())!).pagamentos.length === 1);
  const pgOutro = (await outro.rpc("pagar_comissoes" as never, { _barbearia_id: b.id, _barbeiro_id: bb.id, _inicio: dia, _fim: dia } as never)).data as unknown as { ok: boolean };
  const visP = (await outro.from("comissao_pagamentos").select("id").eq("barbearia_id", b.id)).data ?? [];
  ok("Outro dono não paga, não lê o relatório nem os pagamentos", pgOutro?.ok === false && (await rel(outro)) === null && visP.length === 0);
  const ins = await dono.from("comissao_pagamentos").insert({ barbearia_id: b.id, barbeiro_id: bb.id, inicio: dia, fim: dia, valor: 999, quantidade: 1 } as never);
  ok("Ninguém cria pagamento direto pelo aplicativo", !!ins.error);
} catch (e) {
  falhas++; console.error("ERRO", e);
} finally {
  await admin.from("automacao_envios").delete().eq("barbearia_id", b.id);
  await admin.from("agendamentos").delete().eq("barbearia_id", b.id);
  await admin.from("barbearias").delete().in("id", [b.id, b2.id]);
  await admin.auth.admin.deleteUser(u.user.id);
  await admin.auth.admin.deleteUser(u2.user.id);
}
console.log(falhas ? `\n${falhas} falha(s)` : "\nTudo certo");
process.exit(falhas ? 1 : 0);
