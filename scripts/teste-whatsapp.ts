/**
 * Aceite da integração WhatsApp (Meta simulada: as chamadas à Graph API são interceptadas).
 * Uso: bun scripts/teste-whatsapp.ts — cria 2 barbearias de teste e apaga no fim. Faz chamadas reais à IA.
 */
import { createClient } from "@supabase/supabase-js";
process.env["WHATSAPP_CRYPTO_KEY"] ??= crypto.randomUUID() + crypto.randomUUID();
const SEGREDO_APP = `segredo-teste-${crypto.randomUUID()}`;
process.env["WHATSAPP_APP_SECRET"] = SEGREDO_APP;
const wa = await import("../src/lib/whatsapp.server");
const { agoraNoFuso, somarDias } = await import("../src/lib/tipos");

const enviados: { to: string; body: Record<string, unknown> }[] = [];
let falharPagamento = false;
let modelosSemPermissao = false;
const modelosMeta = new Map<string, { id: string; name: string; status: string; language: string; corpo: Record<string, unknown> }>();
const criacoesModelo: Record<string, unknown>[] = [];
const edicoesModelo: string[] = [];
const fetchReal = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input);
  if (!url.startsWith("https://graph.facebook.com/")) return fetchReal(input, init);
  const body = init?.body ? JSON.parse(String(init.body)) : {};
  const caminho = new URL(url).pathname.split("/").slice(2).join("/");
  if (caminho.endsWith("/message_templates")) {
    if (modelosSemPermissao) return Response.json({ error: { code: 200, message: "Permissions error" } }, { status: 403 });
    if ((init?.method ?? "GET") === "GET") return Response.json({ data: [...modelosMeta.values()] });
    const id = `tpl${modelosMeta.size + 1}${Date.now()}`;
    modelosMeta.set(body.name, { id, name: body.name, status: "PENDING", language: body.language, corpo: body });
    criacoesModelo.push(body);
    return Response.json({ id, status: "PENDING", category: "UTILITY" });
  }
  const tpl = [...modelosMeta.values()].find((t) => t.id === caminho);
  if (tpl && init?.method === "POST") { tpl.status = "PENDING"; edicoesModelo.push(tpl.name); return Response.json({ success: true }); }
  if (url.endsWith("/messages") && falharPagamento)
    return Response.json({ error: { code: 131042, message: "Business eligibility payment issue" } }, { status: 400 });
  if (url.endsWith("/messages")) { enviados.push({ to: body.to, body }); return Response.json({ messages: [{ id: `wamid.out${enviados.length}${Date.now()}` }] }); }
  return Response.json({ display_phone_number: "+55 85 0000-0000" });
}) as typeof fetch;

const admin = createClient(process.env["SUPABASE_URL"]!, process.env["SUPABASE_SERVICE_ROLE_KEY"]!, { auth: { persistSession: false } });
let falhas = 0;
const ok = (n: string, p: boolean, x = "") => { if (!p) falhas++; console.log(`${p ? "OK   " : "FALHA"} ${n}${x ? " — " + x : ""}`); };
const FUSO = "America/Fortaleza";
const ids: string[] = [];
const criar = async (nome: string, pnid: string) => {
  const { data: b, error } = await admin.from("barbearias").insert({ nome, slug: `teste-wa-${pnid}-${Date.now()}`, fuso: FUSO }).select("id").single();
  if (error) throw error;
  ids.push(b!.id);
  await admin.from("assinaturas").update({ plano: "pro", status: "active", current_period_end: new Date(Date.now() + 30 * 864e5).toISOString() }).eq("barbearia_id", b!.id);
  await admin.from("ia_config").insert({ barbearia_id: b!.id, ativo: true });
  await admin.from("whatsapp_config").insert({ barbearia_id: b!.id, phone_number_id: pnid, waba_id: `w${pnid}`, token_cifrado: await wa.cifrar("token-falso"), lembrete_horas: [24, 2] });
  return b!.id as string;
};
const payload = (pnid: string, id: string, from: string, texto: string, extra: Record<string, unknown> = {}) => ({
  entry: [{ changes: [{ field: "messages", value: { metadata: { phone_number_id: pnid }, messages: [{ id, from, type: "text", text: { body: texto }, ...extra }] } }] }],
});
const receber = async (p: unknown) => { for (const i of await wa.guardarEventos(p as Record<string, unknown>)) await wa.processarEvento(i); };

try {
  const A = await criar("Barbearia A", `9${Date.now()}1`);
  const B = await criar("Barbearia B", `9${Date.now()}2`);
  const pnA = (await admin.from("whatsapp_config").select("phone_number_id").eq("barbearia_id", A).single()).data!.phone_number_id;
  const tel = "5585911112222";

  // 1. mensagem real gera resposta (aviso LGPD + resposta da IA)
  const p1 = payload(pnA, `wamid.in${Date.now()}`, tel, "Oi, vocês abrem amanhã?");
  await receber(p1);
  const n1 = enviados.length;
  ok("Mensagem gera resposta", n1 >= 2, `${n1} envio(s)`);
  ok("Primeira mensagem avisa que é assistente virtual", String((enviados[0]?.body["text"] as { body: string })?.body).includes("assistente virtual"));
  // 2. reenvio da Meta não responde de novo
  await receber(p1);
  ok("Reenvio não responde duas vezes", enviados.length === n1);
  // 3. isolamento
  const { count: cB } = await admin.from("conversas").select("*", { count: "exact", head: true }).eq("barbearia_id", B);
  ok("Barbearia B não recebe conversa da A", cB === 0);
  // 4. handoff pausa a IA; resposta humana chega
  const conv = (await admin.from("conversas").select("id").eq("barbearia_id", A).eq("telefone", tel).single()).data!;
  await admin.from("conversas").update({ status: "humano" }).eq("id", conv.id);
  const antes = enviados.length;
  await receber(payload(pnA, `wamid.in2${Date.now()}`, tel, "Quero falar com alguém"));
  ok("Em modo humano a IA não responde", enviados.length === antes);
  const h = await wa.enviarEGravar(A, conv.id, tel, "Oi, aqui é o Carlos da barbearia!", "humano");
  ok("Resposta humana enviada ao cliente", h.ok && enviados.at(-1)?.to === tel);
  // 5. status de entrega atualiza
  const out = (await admin.from("mensagens").select("wa_saida_id").eq("conversa_id", conv.id).eq("papel", "humano").single()).data!.wa_saida_id!;
  await receber({ entry: [{ changes: [{ field: "messages", value: { metadata: { phone_number_id: pnA }, statuses: [{ id: out, status: "delivered", recipient_id: tel }] } }] }] });
  await receber({ entry: [{ changes: [{ field: "messages", value: { metadata: { phone_number_id: pnA }, statuses: [{ id: out, status: "sent", recipient_id: tel }] } }] }] });
  ok("Status 'entregue' não volta para 'enviada'", (await admin.from("mensagens").select("status_entrega").eq("wa_saida_id", out).single()).data?.status_entrega === "delivered");
  // 6a. modelos por barbearia
  const { MODELOS_WA } = await import("../src/lib/whatsapp-modelos");
  const sync = await wa.sincronizarModelos(A, { criar: true });
  ok("Ao conectar, cria os 3 modelos na WABA", sync.ok && criacoesModelo.length === 3, `${criacoesModelo.length}`);
  const aviso = criacoesModelo.find((c) => c["name"] === "barbrix_lembrete_aviso") as { category: string; language: string; components: { text?: string }[] } | undefined;
  ok("Texto do 2º lembrete atualizado (Utilidade, pt_BR)", aviso?.components[0]?.text === "Oi {{1}}! Passando para lembrar: seu horário na {{2}} ({{3}}) é no dia {{4}}, às {{5}}. Até já!" && aviso.category === "UTILITY" && aviso.language === "pt_BR");
  const lemTpl = criacoesModelo.find((c) => c["name"] === "barbrix_lembrete") as { components: { type: string; buttons?: { text: string }[] }[] } | undefined;
  ok("1º lembrete tem botões Confirmar e Cancelar", JSON.stringify(lemTpl?.components.find((c) => c.type === "BUTTONS")?.buttons?.map((b) => b.text)) === '["Confirmar","Cancelar"]');
  await wa.sincronizarModelos(A, { criar: true });
  ok("Sincronizar de novo não duplica modelos", criacoesModelo.length === 3);
  const stA = async () => Object.fromEntries(((await admin.from("whatsapp_modelos").select("nome, status, motivo").eq("barbearia_id", A)).data ?? []).map((x) => [x.nome, x]));
  ok("Status inicial 'pendente'", Object.values(await stA()).every((x) => x.status === "PENDING"));
  // lembrete não sai enquanto o modelo não está aprovado
  const brT = (await admin.from("barbeiros").insert({ barbearia_id: A, nome: "Temp", ativo: true }).select("id").single()).data!;
  const svT = (await admin.from("servicos").insert({ barbearia_id: A, nome: "Temp", preco: 1, duracao: 30 }).select("id").single()).data!;
  const iniT = new Date(Date.now() + 10 * 3600_000);
  const { data: agT } = await admin.from("agendamentos").insert({ barbearia_id: A, barbeiro_id: brT.id, servico_id: svT.id, cliente: "Temp", cliente_whatsapp: "5585900009999",
    data_hora: new Intl.DateTimeFormat("sv-SE", { timeZone: FUSO, dateStyle: "short", timeStyle: "short" }).format(iniT).replace(" ", "T"),
    inicio: iniT.toISOString(), fim: new Date(iniT.getTime() + 30 * 60_000).toISOString(), total: 1, status: "pendente" } as never).select("id").single();
  const eT = enviados.length;
  await wa.enviarLembretes();
  ok("Lembrete não sai com modelo pendente", enviados.length === eT);
  await admin.from("agendamentos").delete().eq("id", (agT as { id: string }).id);
  // webhook de status: rejeitado com motivo, depois reenviar
  const t = (n: string) => modelosMeta.get(n)!;
  await receber({ entry: [{ id: `w${pnA}`, time: Date.now(), changes: [{ field: "message_template_status_update", value: { event: "REJECTED", message_template_id: t("barbrix_retomada").id, message_template_name: "barbrix_retomada", reason: "INVALID_FORMAT" } }] }] });
  ok("Rejeição chega pelo webhook com motivo", (await stA())["barbrix_retomada"]?.status === "REJECTED" && (await stA())["barbrix_retomada"]?.motivo === "INVALID_FORMAT");
  const { count: wabaB } = await admin.from("whatsapp_modelos").select("*", { count: "exact", head: true }).eq("barbearia_id", B);
  ok("Status de modelo não vaza para outra barbearia", wabaB === 0);
  ok("Retomada bloqueada sem aprovação", !(await wa.modeloAprovado(admin as never, A, "barbrix_retomada")));
  t("barbrix_retomada").status = "REJECTED";
  await admin.from("whatsapp_modelos").update({ versao: 0 }).eq("barbearia_id", A).eq("nome", "barbrix_retomada");
  await wa.sincronizarModelos(A, { criar: true, somente: "barbrix_retomada" });
  ok("Reenviar edita o modelo rejeitado na Meta", edicoesModelo.includes("barbrix_retomada") && (await stA())["barbrix_retomada"]?.status === "PENDING");
  // sem permissão
  modelosSemPermissao = true;
  const sp = await wa.sincronizarModelos(B, { criar: true });
  modelosSemPermissao = false;
  const stB = ((await admin.from("whatsapp_modelos").select("status").eq("barbearia_id", B)).data ?? []);
  ok("Token sem permissão: marca para criação manual", sp.ok && sp.semPermissao && stB.length === 3 && stB.every((x) => x.status === "SEM_PERMISSAO"));
  // aprova todos para os testes de lembrete
  for (const m of MODELOS_WA)
    await receber({ entry: [{ id: `w${pnA}`, time: Date.now(), changes: [{ field: "message_template_status_update", value: { event: "APPROVED", message_template_id: t(m.nome).id, message_template_name: m.nome } }] }] });
  ok("Aprovação chega pelo webhook", Object.values(await stA()).every((x) => x.status === "APPROVED"));
  await admin.from("agendamentos").delete().eq("barbeiro_id", brT.id);
  await admin.from("barbeiros").delete().eq("id", brT.id);

  // 6. lembretes: 1º (24 h) com botões, 2º (2 h) só aviso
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
  const botaoCancelar = (de: string, ctx: string) => receber({ entry: [{ changes: [{ field: "messages", value: { metadata: { phone_number_id: pnA },
    messages: [{ id: `wamid.btn${crypto.randomUUID()}`, from: de, type: "button", button: { payload: "Cancelar", text: "Cancelar" }, context: { id: ctx } }] } }] }] });
  const tel2 = "5585933334444", tel3 = "5585955556666", tel4 = "5585977778888";
  const agDentro = await novoAg(20 * 60, tel2); // 20 h: 1º lembrete, dentro do prazo (2 h)
  const agFora = await novoAg(23 * 60, tel3);   // 23 h: 1º lembrete; prazo vai ser 24 h
  const agAviso = await novoAg(90, tel4);       // 1h30: só o 2º lembrete
  const e0 = enviados.length;
  await wa.enviarLembretes();
  await wa.enviarLembretes();
  const tpl = enviados.slice(e0).filter((e) => e.body["type"] === "template");
  const nomeTpl = (t: string) => (tpl.find((e) => e.to === t)?.body["template"] as { name?: string } | undefined)?.name;
  ok("Cada agendamento recebe um lembrete, sem duplicar", tpl.length === 3, `${tpl.length}`);
  ok("1º lembrete usa o modelo com botões", nomeTpl(tel2) === "barbrix_lembrete" && nomeTpl(tel3) === "barbrix_lembrete");
  ok("2º lembrete usa o modelo só de aviso", nomeTpl(tel4) === "barbrix_lembrete_aviso");
  const lemDe = async (ag: string) => (await admin.from("lembretes").select("wa_message_id, tipo").eq("agendamento_id", ag).single()).data!;
  // Cancelar dentro do prazo
  await botaoCancelar(tel2, (await lemDe(agDentro)).wa_message_id!);
  ok("Botão Cancelar dentro do prazo cancela", (await statusAg(agDentro)) === "cancelado");
  // Cancelar fora do prazo
  await admin.from("barbearias").update({ prazo_cancelamento_min: 24 * 60 }).eq("id", A);
  const e1 = enviados.length;
  await botaoCancelar(tel3, (await lemDe(agFora)).wa_message_id!);
  ok("Botão Cancelar fora do prazo NÃO cancela", (await statusAg(agFora)) === "pendente");
  const resp = String((enviados.slice(e1).find((e) => e.to === tel3)?.body["text"] as { body?: string } | undefined)?.body ?? "");
  ok("Responde com a mensagem do prazo", /até 24 h antes/.test(resp), resp.slice(0, 80));
  const cv3 = (await admin.from("conversas").select("status, motivo_handoff, handoff_visto").eq("barbearia_id", A).eq("telefone", tel3).single()).data;
  ok("Conversa passa para a equipe com motivo e aviso no sino", cv3?.status === "humano" && !!cv3.motivo_handoff && cv3.handoff_visto === false, cv3?.motivo_handoff ?? "");
  // Cancelar pelo 2º lembrete (sem botão): não cancela
  await admin.from("barbearias").update({ prazo_cancelamento_min: 0 }).eq("id", A);
  await botaoCancelar(tel4, (await lemDe(agAviso)).wa_message_id!);
  ok("2º lembrete não permite cancelar", (await statusAg(agAviso)) === "pendente" && (await lemDe(agAviso)).tipo === "aviso");
  // Cancelar por texto fora do prazo (IA real)
  await admin.from("barbearias").update({ prazo_cancelamento_min: 24 * 60 }).eq("id", A);
  const tel5 = "5585912121212";
  const agTexto = await novoAg(22 * 60, tel5);
  await receber(payload(pnA, `wamid.cx${Date.now()}`, tel5, "Oi, sou o João. Quero cancelar meu horário de amanhã, por favor."));
  await receber(payload(pnA, `wamid.cx2${Date.now()}`, tel5, "Sim, pode cancelar o corte."));
  const cv5 = (await admin.from("conversas").select("status, motivo_handoff").eq("barbearia_id", A).eq("telefone", tel5).single()).data;
  ok("Cancelar por texto fora do prazo não cancela", (await statusAg(agTexto)) === "pendente");
  ok("Cancelar por texto fora do prazo passa para a equipe", cv5?.status === "humano", `${cv5?.status} · ${cv5?.motivo_handoff ?? ""}`);
  await admin.from("barbearias").update({ prazo_cancelamento_min: 120 }).eq("id", A);

  // 7. Webhook: assinatura inválida e ausente são recusadas sem processar
  const corpoWh = JSON.stringify(payload(pnA, `wamid.wh${Date.now()}`, "5585900001111", "teste webhook"));
  const contar = async () => (await admin.from("whatsapp_eventos").select("*", { count: "exact", head: true }).eq("barbearia_id", A)).count ?? 0;
  const antesWh = await contar();
  const req = (h: Record<string, string>) => new Request("http://x/api/public/whatsapp/webhook", { method: "POST", body: corpoWh, headers: h });
  const rInv = await wa.receberWebhook(req({ "x-hub-signature-256": "sha256=" + "0".repeat(64) }));
  const rSem = await wa.receberWebhook(req({}));
  const rMal = await wa.receberWebhook(req({ "x-hub-signature-256": "md5=abc" }));
  const textos = [await rInv.text(), await rSem.text(), await rMal.text()];
  ok("Assinatura inválida é recusada (401)", rInv.status === 401);
  ok("Sem assinatura é recusada (401)", rSem.status === 401 && rMal.status === 401);
  ok("Requisições recusadas não guardam nada", (await contar()) === antesWh);
  ok("Respostas não revelam o segredo", textos.every((t) => !t.includes(SEGREDO_APP) && !t.includes(SEGREDO_APP.slice(0, 12))), textos.join(" | "));
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(SEGREDO_APP), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = [...new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(corpoWh)))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const rOk = await wa.receberWebhook(req({ "x-hub-signature-256": `sha256=${sig}` }));
  ok("Assinatura válida é aceita e guardada", rOk.status === 200 && (await contar()) === antesWh + 1);

  // 8. Próprio número da barbearia é ignorado
  await admin.from("whatsapp_config").update({ numero_exibicao: "+55 85 9999-0000" }).eq("barbearia_id", A);
  const e2 = enviados.length;
  await receber(payload(pnA, `wamid.self${Date.now()}`, "558599990000", "Mensagem do próprio número"));
  const { count: cSelf } = await admin.from("conversas").select("*", { count: "exact", head: true }).eq("barbearia_id", A).eq("telefone", "558599990000");
  ok("Mensagem do próprio número é ignorada", enviados.length === e2 && cSelf === 0);

  // 9. Limite de mensagens por telefone vale no WhatsApp
  const tel6 = "5585934343434";
  await receber(payload(pnA, `wamid.l0${Date.now()}`, tel6, "Oi"));
  const cv6 = (await admin.from("conversas").select("id").eq("barbearia_id", A).eq("telefone", tel6).single()).data!;
  await admin.from("mensagens").insert(Array.from({ length: 20 }, (_, n) => ({ conversa_id: cv6.id, barbearia_id: A, papel: "cliente", conteudo: `spam ${n}` })));
  const e3 = enviados.length;
  await receber(payload(pnA, `wamid.l1${Date.now()}`, tel6, "Mais uma"));
  ok("Limite por telefone para a IA no WhatsApp", enviados.length === e3);

  // 10. Cota mensal de IA vale no WhatsApp e avisa o dono uma vez
  const mes = agoraNoFuso(FUSO).dataISO.slice(0, 8) + "01";
  await admin.from("ia_uso_mensal").upsert({ barbearia_id: B, mes, conversas: 999999, cota_avisada: false }, { onConflict: "barbearia_id,mes" });
  const pnB = (await admin.from("whatsapp_config").select("phone_number_id").eq("barbearia_id", B).single()).data!.phone_number_id;
  const e4 = enviados.length;
  await receber(payload(pnB, `wamid.c1${Date.now()}`, "5585956565656", "Quero marcar"));
  const msgCota = enviados.slice(e4);
  const usoB = (await admin.from("ia_uso_mensal").select("cota_avisada").eq("barbearia_id", B).eq("mes", mes).single()).data;
  const { count: convB } = await admin.from("conversas").select("*", { count: "exact", head: true }).eq("barbearia_id", B);
  ok("Cota esgotada: IA não abre conversa", convB === 0);
  ok("Cota esgotada: cliente recebe só o recado de equipe", msgCota.length === 1);
  ok("Cota esgotada: dono avisado (sino)", usoB?.cota_avisada === true);

  // 11. Falta de pagamento na Meta vira aviso no painel
  falharPagamento = true;
  const rp = await wa.enviarWA(A, tel, { type: "text", text: { body: "x" } });
  falharPagamento = false;
  const alerta = (await admin.from("whatsapp_config").select("alerta_pagamento").eq("barbearia_id", A).single()).data?.alerta_pagamento;
  ok("Recusa por pagamento gera aviso claro", !rp.ok && !!alerta && /forma de pagamento/.test(alerta));
  const outP = (await admin.from("mensagens").select("wa_saida_id").eq("conversa_id", conv.id).eq("papel", "humano").single()).data!.wa_saida_id!;
  await receber({ entry: [{ changes: [{ field: "messages", value: { metadata: { phone_number_id: pnA }, statuses: [{ id: outP, status: "read", recipient_id: tel }] } }] }] });
  ok("Aviso some quando uma mensagem é entregue", !(await admin.from("whatsapp_config").select("alerta_pagamento").eq("barbearia_id", A).single()).data?.alerta_pagamento);

  // 12. Push com conteúdo cifrado (telefone e motivo)
  const { cifrarPush } = await import("../src/lib/push.functions");
  const parUA = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
  const b64u = (u: Uint8Array) => btoa(String.fromCharCode(...u)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const pubUA = new Uint8Array((await crypto.subtle.exportKey("raw", parUA.publicKey)) as ArrayBuffer);
  const corpoPush = await cifrarPush(b64u(pubUA), b64u(crypto.getRandomValues(new Uint8Array(16))), JSON.stringify({ body: "+5585 · motivo" }));
  ok("Push leva conteúdo cifrado (sem texto aberto)", corpoPush.length > 86 && !new TextDecoder().decode(corpoPush).includes("motivo"));
  void agoraNoFuso; void somarDias;
} finally {
  for (const id of ids) await admin.from("barbearias").delete().eq("id", id);
}
console.log(falhas ? `\n${falhas} falha(s)` : "\nTodos os critérios passaram.");
process.exit(falhas ? 1 : 0);
