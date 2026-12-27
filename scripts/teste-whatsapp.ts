/**
 * Aceite do atendimento por WhatsApp (worker simulado: as chamadas HTTP a ele são interceptadas).
 * Uso: bun scripts/teste-whatsapp.ts — cria 2 barbearias de teste e apaga no fim. Faz chamadas reais à IA.
 */
import { createClient } from "@supabase/supabase-js";
process.env["WHATSAPP_WORKER_SECRET"] = "x".repeat(32);
process.env["WHATSAPP_WORKER_URL"] = "http://worker.teste";
const wa = await import("../src/lib/whatsapp.server");
const { agoraNoFuso } = await import("../src/lib/tipos");

const enviados: { to: string; texto: string }[] = [];
let conectado = true;
const fetchReal = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input);
  if (!url.startsWith("http://worker.teste/")) return fetchReal(input, init);
  if (!url.endsWith("/enviar")) return Response.json({ status: conectado ? "conectado" : "desconectado" });
  const c = JSON.parse(String(init?.body)) as { para: string; texto: string };
  enviados.push({ to: c.para, texto: c.texto });
  return Response.json({ ok: true, id: `out${enviados.length}${Date.now()}` });
}) as typeof fetch;

const admin = createClient(process.env["SUPABASE_URL"]!, process.env["SUPABASE_SERVICE_ROLE_KEY"]!, { auth: { persistSession: false } });
let falhas = 0;
const ok = (n: string, p: boolean, x = "") => { if (!p) falhas++; console.log(`${p ? "OK   " : "FALHA"} ${n}${x ? " — " + x : ""}`); };
const FUSO = "America/Fortaleza";
const ids: string[] = [];
const criar = async (nome: string, sufixo: string) => {
  const { data: b, error } = await admin.from("barbearias").insert({ nome, slug: `teste-wa-${sufixo}-${Date.now()}`, fuso: FUSO }).select("id").single();
  if (error) throw error;
  ids.push(b!.id);
  await admin.from("assinaturas").update({ plano: "pro", status: "active", current_period_end: new Date(Date.now() + 30 * 864e5).toISOString() }).eq("barbearia_id", b!.id);
  await admin.from("ia_config").insert({ barbearia_id: b!.id, ativo: true });
  await admin.from("whatsapp_config").insert({ barbearia_id: b!.id, metodo: "qrcode", lembrete_horas: [24, 2] });
  return b!.id as string;
};
const receber = async (barbearia: string, id: string, from: string, texto: string) => {
  const ev = await wa.guardarMensagem(barbearia, { id, from, type: "text", text: { body: texto } });
  if (ev) await wa.processarEvento(ev);
};

try {
  const A = await criar("Barbearia A", "a");
  const B = await criar("Barbearia B", "b");
  const tel = "5585911112222";

  // 1. mensagem real gera resposta (aviso LGPD + resposta da IA)
  const id1 = `in${Date.now()}`;
  await receber(A, id1, tel, "Oi, vocês abrem amanhã?");
  const n1 = enviados.length;
  ok("Mensagem gera resposta", n1 >= 2, `${n1} envio(s)`);
  ok("Primeira mensagem avisa que é assistente virtual", !!enviados[0]?.texto.includes("assistente virtual"));
  // 2. a mesma mensagem não é respondida de novo
  await receber(A, id1, tel, "Oi, vocês abrem amanhã?");
  ok("Reenvio não responde duas vezes", enviados.length === n1);
  // 3. isolamento
  const { count: cB } = await admin.from("conversas").select("*", { count: "exact", head: true }).eq("barbearia_id", B);
  ok("Barbearia B não recebe conversa da A", cB === 0);
  // 4. handoff pausa a IA; resposta humana chega
  const conv = (await admin.from("conversas").select("id").eq("barbearia_id", A).eq("telefone", tel).single()).data!;
  await admin.from("conversas").update({ status: "humano" }).eq("id", conv.id);
  const antes = enviados.length;
  await receber(A, `wamid.in2${Date.now()}`, tel, "Quero falar com alguém");
  ok("Em modo humano a IA não responde", enviados.length === antes);
  const h = await wa.enviarEGravar(A, conv.id, tel, "Oi, aqui é o Carlos da barbearia!", "humano");
  ok("Resposta humana enviada ao cliente", h.ok && enviados.at(-1)?.to === tel);
  // 5. status de entrega atualiza
  const out = (await admin.from("mensagens").select("wa_saida_id").eq("conversa_id", conv.id).eq("papel", "humano").single()).data!.wa_saida_id!;
  await wa.atualizarEntrega(A, out, "delivered");
  await wa.atualizarEntrega(A, out, "sent");
  ok("Status 'entregue' não volta para 'enviada'", (await admin.from("mensagens").select("status_entrega").eq("wa_saida_id", out).single()).data?.status_entrega === "delivered");
  // 5b. resposta do dono pelo celular pausa a IA
  await admin.from("conversas").update({ status: "ia" }).eq("id", conv.id);
  await wa.respostaPeloCelular(A, tel, `cel${Date.now()}`, "Respondi do meu celular");
  ok("Resposta pelo celular pausa a IA", (await admin.from("conversas").select("status").eq("id", conv.id).single()).data?.status === "humano");
  // 6. lembretes: 1º (24 h) aceita CONFIRMAR/CANCELAR, 2º (2 h) só avisa
  const br = (await admin.from("barbeiros").insert({ barbearia_id: A, nome: "Carlos", ativo: true }).select("id").single()).data!;
  const sv = (await admin.from("servicos").insert({ barbearia_id: A, nome: "Corte", preco: 40, duracao: 30 }).select("id").single()).data!;
  const novoAg = async (minutos: number, telefone: string) => {
    const ini = new Date(Date.now() + minutos * 60_000);
    const local = new Intl.DateTimeFormat("sv-SE", { timeZone: FUSO, dateStyle: "short", timeStyle: "short" }).format(ini).replace(" ", "T");
    const { data, error } = await admin.from("agendamentos").insert({ barbearia_id: A, barbeiro_id: br.id, servico_id: sv.id, cliente: "João Silva", cliente_whatsapp: telefone,
      data_hora: local, inicio: ini.toISOString(), fim: new Date(ini.getTime() + 30 * 60_000).toISOString(), total: 40, status: "pendente" } as never).select("id").single();
    if (error) throw error;
    return (data as { id: string }).id;
  };
  const statusAg = async (id: string) => (await admin.from("agendamentos").select("status").eq("id", id).single()).data?.status;
  const cancelar = (de: string) => receber(A, `c${crypto.randomUUID()}`, de, "CANCELAR");
  const tel2 = "5585933334444", tel3 = "5585955556666", tel4 = "5585977778888";
  const agDentro = await novoAg(20 * 60, tel2); // 20 h: 1º lembrete, dentro do prazo (2 h)
  const agFora = await novoAg(23 * 60, tel3);   // 23 h: 1º lembrete; prazo vai ser 24 h
  const agAviso = await novoAg(90, tel4);       // 1h30: só o 2º lembrete
  const e0 = enviados.length;
  conectado = false;
  await wa.enviarLembretes();
  ok("Desconectado: lembrete espera, não se perde", enviados.length === e0);
  conectado = true;
  await wa.enviarLembretes();
  await wa.enviarLembretes();
  const lem = enviados.slice(e0);
  const textoDe = (t: string) => lem.find((e) => e.to === t)?.texto ?? "";
  ok("Cada agendamento recebe um lembrete, sem duplicar", lem.length === 3, `${lem.length}`);
  ok("1º lembrete pede CONFIRMAR ou CANCELAR", /CONFIRMAR ou CANCELAR/.test(textoDe(tel2)) && /CONFIRMAR ou CANCELAR/.test(textoDe(tel3)));
  ok("2º lembrete só avisa", textoDe(tel4) !== "" && !/CANCELAR/.test(textoDe(tel4)));
  const lemDe = async (ag: string) => (await admin.from("lembretes").select("tipo").eq("agendamento_id", ag).single()).data!;
  // Cancelar dentro do prazo
  await cancelar(tel2);
  ok("CANCELAR dentro do prazo cancela", (await statusAg(agDentro)) === "cancelado");
  // Cancelar fora do prazo
  await admin.from("barbearias").update({ prazo_cancelamento_min: 24 * 60 }).eq("id", A);
  const e1 = enviados.length;
  await cancelar(tel3);
  ok("CANCELAR fora do prazo NÃO cancela", (await statusAg(agFora)) === "pendente");
  const resp = enviados.slice(e1).find((e) => e.to === tel3)?.texto ?? "";
  ok("Responde com a mensagem do prazo", /até 24 h antes/.test(resp), resp.slice(0, 80));
  const cv3 = (await admin.from("conversas").select("status, motivo_handoff, handoff_visto").eq("barbearia_id", A).eq("telefone", tel3).single()).data;
  ok("Conversa passa para a equipe com motivo e aviso no sino", cv3?.status === "humano" && !!cv3.motivo_handoff && cv3.handoff_visto === false, cv3?.motivo_handoff ?? "");
  // Cancelar pelo 2º lembrete (só aviso): não cancela
  await admin.from("barbearias").update({ prazo_cancelamento_min: 0 }).eq("id", A);
  await cancelar(tel4);
  ok("2º lembrete não permite cancelar", (await statusAg(agAviso)) === "pendente" && (await lemDe(agAviso)).tipo === "aviso");
  // Cancelar por texto fora do prazo (IA real)
  await admin.from("barbearias").update({ prazo_cancelamento_min: 24 * 60 }).eq("id", A);
  const tel5 = "5585912121212";
  const agTexto = await novoAg(22 * 60, tel5);
  await receber(A, `wamid.cx${Date.now()}`, tel5, "Oi, sou o João. Quero cancelar meu horário de amanhã, por favor.");
  await receber(A, `wamid.cx2${Date.now()}`, tel5, "Sim, pode cancelar o corte.");
  const cv5 = (await admin.from("conversas").select("status, motivo_handoff").eq("barbearia_id", A).eq("telefone", tel5).single()).data;
  ok("Cancelar por texto fora do prazo não cancela", (await statusAg(agTexto)) === "pendente");
  ok("Cancelar por texto fora do prazo passa para a equipe", cv5?.status === "humano", `${cv5?.status} · ${cv5?.motivo_handoff ?? ""}`);
  await admin.from("barbearias").update({ prazo_cancelamento_min: 120 }).eq("id", A);

  // 8. Próprio número da barbearia é ignorado
  await admin.from("whatsapp_config").update({ numero_exibicao: "+55 85 9999-0000" }).eq("barbearia_id", A);
  const e2 = enviados.length;
  await receber(A, `wamid.self${Date.now()}`, "558599990000", "Mensagem do próprio número");
  const { count: cSelf } = await admin.from("conversas").select("*", { count: "exact", head: true }).eq("barbearia_id", A).eq("telefone", "558599990000");
  ok("Mensagem do próprio número é ignorada", enviados.length === e2 && cSelf === 0);

  // 9. Limite de mensagens por telefone vale no WhatsApp
  const tel6 = "5585934343434";
  await receber(A, `wamid.l0${Date.now()}`, tel6, "Oi");
  const cv6 = (await admin.from("conversas").select("id").eq("barbearia_id", A).eq("telefone", tel6).single()).data!;
  await admin.from("mensagens").insert(Array.from({ length: 20 }, (_, n) => ({ conversa_id: cv6.id, barbearia_id: A, papel: "cliente", conteudo: `spam ${n}` })));
  const e3 = enviados.length;
  await receber(A, `wamid.l1${Date.now()}`, tel6, "Mais uma");
  ok("Limite por telefone para a IA no WhatsApp", enviados.length === e3);

  // 10. Cota mensal de IA vale no WhatsApp e avisa o dono uma vez
  const mes = agoraNoFuso(FUSO).dataISO.slice(0, 8) + "01";
  await admin.from("ia_uso_mensal").upsert({ barbearia_id: B, mes, conversas: 999999, cota_avisada: false }, { onConflict: "barbearia_id,mes" });
  const e4 = enviados.length;
  await receber(B, `wamid.c1${Date.now()}`, "5585956565656", "Quero marcar");
  const msgCota = enviados.slice(e4);
  const usoB = (await admin.from("ia_uso_mensal").select("cota_avisada").eq("barbearia_id", B).eq("mes", mes).single()).data;
  const { count: convB } = await admin.from("conversas").select("*", { count: "exact", head: true }).eq("barbearia_id", B);
  ok("Cota esgotada: IA não abre conversa", convB === 0);
  ok("Cota esgotada: cliente recebe só o recado de equipe", msgCota.length === 1);
  ok("Cota esgotada: dono avisado (sino)", usoB?.cota_avisada === true);

  // 12. Push com conteúdo cifrado (telefone e motivo)
  const { cifrarPush } = await import("../src/lib/push.functions");
  const parUA = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
  const b64u = (u: Uint8Array) => btoa(String.fromCharCode(...u)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const pubUA = new Uint8Array((await crypto.subtle.exportKey("raw", parUA.publicKey)) as ArrayBuffer);
  const corpoPush = await cifrarPush(b64u(pubUA), b64u(crypto.getRandomValues(new Uint8Array(16))), JSON.stringify({ body: "+5585 · motivo" }));
  ok("Push leva conteúdo cifrado (sem texto aberto)", corpoPush.length > 86 && !new TextDecoder().decode(corpoPush).includes("motivo"));
} finally {
  for (const id of ids) await admin.from("barbearias").delete().eq("id", id);
}
console.log(falhas ? `\n${falhas} falha(s)` : "\nTodos os critérios passaram.");
process.exit(falhas ? 1 : 0);
