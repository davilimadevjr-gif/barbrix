// WhatsApp por barbearia via QR Code. Só roda no servidor.
// As sessões vivem no worker (src/worker/whatsapp.ts); aqui ficam as regras e o cliente HTTP dele.
import { processarTurno } from "./atendente.server";
import { telefoneCanonico } from "./telefone";
import { textoWA } from "./whatsapp-textos";

type Admin = Awaited<typeof import("@/integrations/supabase/client.server")>["supabaseAdmin"];
const admin = async (): Promise<Admin> => (await import("@/integrations/supabase/client.server")).supabaseAdmin;

// ---------- cliente do worker ----------
export interface EstadoWA {
  status: "desconectado" | "conectando" | "qr" | "conectado";
  qr?: string;
  numero?: string;
  erro?: string;
}

export async function chamarWorker<T>(metodo: "GET" | "POST" | "DELETE", caminho: string, corpo?: unknown): Promise<T> {
  const segredo = process.env["WHATSAPP_WORKER_SECRET"];
  if (!segredo) throw new Error("WHATSAPP_WORKER_SECRET ausente");
  const r = await fetch(`${process.env["WHATSAPP_WORKER_URL"] ?? "http://127.0.0.1:3100"}${caminho}`, {
    method: metodo,
    headers: { authorization: `Bearer ${segredo}`, "content-type": "application/json" },
    body: corpo === undefined ? null : JSON.stringify(corpo),
    signal: AbortSignal.timeout(30_000),
  });
  if (!r.ok) throw new Error(`worker do WhatsApp respondeu ${r.status}`);
  return (await r.json()) as T;
}

export const conectadoWA = (barbeariaId: string) =>
  chamarWorker<EstadoWA>("GET", `/sessoes/${barbeariaId}`).then((e) => e.status === "conectado", () => false);

/** Espaço entre mensagens iniciadas pela barbearia: rajadas aumentam o risco de bloqueio do número. */
export const pausaEntreEnvios = () => new Promise((r) => setTimeout(r, 5_000 + Math.random() * 7_000));

async function configDa(db: Admin, barbeariaId: string) {
  const { data } = await db.from("whatsapp_config").select("*").eq("barbearia_id", barbeariaId).maybeSingle();
  return data;
}

export type EnvioWA = { ok: true; id: string } | { ok: false; erro: string };

/** Envia texto pela sessão da barbearia. Falhas ficam registradas na mensagem/lembrete por quem chamou. */
export async function enviarWA(barbeariaId: string, para: string, texto: string): Promise<EnvioWA> {
  try {
    return await chamarWorker<EnvioWA>("POST", `/sessoes/${barbeariaId}/enviar`, { para: telefoneDigitos(para), texto });
  } catch (e) {
    console.error("enviarWA", e);
    return { ok: false, erro: "O serviço do WhatsApp está fora do ar." };
  }
}
// quem já tem DDI (wa_id) fica como está; telefone local vira a forma canônica
const telefoneDigitos = (t: string) => { const d = t.replace(/\D/g, ""); return d.length > 11 ? d : telefoneCanonico(t); };

/** Envia texto e grava como mensagem da conversa (ia/humano) com id e status de entrega. */
export async function enviarEGravar(barbeariaId: string, conversaId: string, tel: string, texto: string, papel: "ia" | "humano") {
  const db = await admin();
  // responde sempre para o wa_id original do WhatsApp (pode vir sem o nono dígito)
  const { data: conv } = await db.from("conversas").select("wa_id").eq("id", conversaId).maybeSingle();
  const r = await enviarWA(barbeariaId, conv?.wa_id || tel, texto.slice(0, 4000));
  await db.from("mensagens").insert({
    conversa_id: conversaId, barbearia_id: barbeariaId, papel, conteudo: texto.slice(0, 4000),
    wa_saida_id: r.ok ? r.id : null, status_entrega: r.ok ? "aceita" : "falhou", erro_envio: r.ok ? null : r.erro,
  });
  await db.from("conversas").update({ ultima_msg_em: new Date().toISOString() }).eq("id", conversaId);
  return r;
}

async function avisarDono(barbeariaId: string, aviso: { title: string; body: string; url?: string; tag?: string }) {
  const { enviarPushBarbearia } = await import("./push.functions");
  await enviarPushBarbearia(barbeariaId, aviso).catch(() => {});
}

// ---------- inbox ----------
export interface MsgWA {
  id: string; from: string; type: string;
  text?: { body: string };
  context?: { id: string };
  /** Duração do áudio. */
  segundos?: number;
}

export const AUDIO_MAXIMO_S = 120;
const ouvidos = new Map<string, number[]>(); // freio de custo por contato; vive no processo do worker

/** Transcreve o áudio de um cliente só quando o atendente vai poder usar. "" = segue como mensagem sem texto. */
export async function ouvirAudio(barbeariaId: string, m: MsgWA, baixar: () => Promise<Uint8Array>): Promise<string> {
  try {
    if ((m.segundos ?? 0) > AUDIO_MAXIMO_S) return "";
    const db = await admin();
    const [cfg, { data: ia }, { data: liberado }] = await Promise.all([
      configDa(db, barbeariaId),
      db.from("ia_config").select("ativo").eq("barbearia_id", barbeariaId).maybeSingle(),
      db.rpc("recurso_liberado", { _id: barbeariaId, _recurso: "atendente_ia" } as never),
    ]);
    if (!cfg?.ativo || !ia?.ativo || !liberado) return "";
    const chave = `${barbeariaId}:${m.from}`;
    const agora = Date.now();
    const recentes = (ouvidos.get(chave) ?? []).filter((t) => agora - t < 10 * 60_000);
    if (recentes.length >= 10) return "";
    ouvidos.set(chave, [...recentes, agora]);
    const { transcreverAudio } = await import("./transcricao.server");
    return await transcreverAudio(await baixar());
  } catch (e) {
    console.error("ouvirAudio", e instanceof Error ? e.message : "erro");
    return "";
  }
}

/** Guarda a mensagem antes de processar (dedupe pela chave única). Devolve null se já existia. */
export async function guardarMensagem(barbeariaId: string, m: MsgWA): Promise<string | null> {
  const db = await admin();
  const { data, error } = await db.from("whatsapp_eventos")
    .upsert({ chave: `msg:${barbeariaId}:${m.id}`, tipo: "mensagem", barbearia_id: barbeariaId, payload: { messages: [m] } as never }, { onConflict: "chave", ignoreDuplicates: true })
    .select("id");
  if (error) throw new Error(`falha ao guardar mensagem: ${error.message}`);
  return data?.[0]?.id ?? null;
}

const ORDEM: Record<string, number> = { aceita: 0, sent: 1, delivered: 2, read: 3, failed: 4 };

/** Recibos de entrega e leitura. Nunca volta para um estado anterior. */
export async function atualizarEntrega(barbeariaId: string, id: string, status: "sent" | "delivered" | "read" | "failed") {
  const db = await admin();
  const { data: m } = await db.from("mensagens").select("id, status_entrega").eq("barbearia_id", barbeariaId).eq("wa_saida_id", id).maybeSingle();
  if (m && ORDEM[status]! > (ORDEM[m.status_entrega ?? "aceita"] ?? 0)) await db.from("mensagens").update({ status_entrega: status }).eq("id", m.id);
  await db.from("lembretes").update({ status }).eq("barbearia_id", barbeariaId).eq("wa_message_id", id).neq("status", "read");
  await db.from("automacao_envios").update({ status }).eq("barbearia_id", barbeariaId).eq("mensagem_id", id).neq("status", "read");
}

/** O dono respondeu pelo próprio celular: grava na conversa e pausa a IA nela. */
export async function respostaPeloCelular(barbeariaId: string, para: string, id: string, texto: string) {
  const db = await admin();
  const { data: c } = await db.from("conversas").select("id").eq("barbearia_id", barbeariaId).eq("canal", "whatsapp")
    .eq("telefone", telefoneCanonico(`+${para}`)).neq("status", "encerrada").order("ultima_msg_em", { ascending: false }).limit(1).maybeSingle();
  if (!c) return;
  await db.from("mensagens").insert({ conversa_id: c.id, barbearia_id: barbeariaId, papel: "humano", conteudo: texto.slice(0, 4000), wa_saida_id: id, status_entrega: "sent" });
  await db.from("conversas").update({ status: "humano", handoff_visto: true, ultima_msg_em: new Date().toISOString() }).eq("id", c.id);
}

/** Sessão aberta: registra o número. Recusa se ele já atende outro estabelecimento. */
export async function aoConectarWA(barbeariaId: string, numero: string): Promise<{ ok: boolean; erro?: string }> {
  const db = await admin();
  const exibicao = `+${numero}`;
  const { data: outro, error: e1 } = await db.from("whatsapp_config").select("barbearia_id").eq("numero_exibicao", exibicao).eq("metodo", "qrcode").not("verificado_em", "is", null).neq("barbearia_id", barbeariaId).limit(1);
  if (e1) throw new Error(e1.message);
  if (outro?.length) return { ok: false, erro: "Este número já está conectado a outro estabelecimento." };
  const agora = new Date().toISOString();
  const { error } = await db.from("whatsapp_config").upsert(
    { barbearia_id: barbeariaId, metodo: "qrcode", numero_exibicao: exibicao, verificado_em: agora, ultimo_erro: null, alerta_pagamento: null, alerta_pagamento_em: null, updated_at: agora } as never, // types.ts ainda não tem a 0034
    { onConflict: "barbearia_id" });
  if (error) throw new Error(error.message);
  return { ok: true };
}

/** A sessão caiu de vez (saiu pelo celular ou foi bloqueada): guarda o motivo e avisa o dono. */
export async function aoDesconectarWA(barbeariaId: string, motivo: string) {
  const db = await admin();
  await db.from("whatsapp_config").update({ ultimo_erro: motivo, verificado_em: null }).eq("barbearia_id", barbeariaId);
  await avisarDono(barbeariaId, { title: "WhatsApp desconectado", body: motivo, url: "/painel/atendente", tag: "wa-desconectado" });
}

export async function processarEvento(id: string) {
  const db = await admin();
  const { data: ev } = await db.from("whatsapp_eventos").select("*").eq("id", id).maybeSingle();
  if (!ev || ev.processado_em) return;
  await db.from("whatsapp_eventos").update({ tentativas: ev.tentativas + 1 }).eq("id", id);
  try {
    const v = ev.payload as unknown as { messages?: MsgWA[] };
    if (ev.tipo === "mensagem" && ev.barbearia_id && v.messages?.[0]) await tratarMensagem(ev.barbearia_id, v.messages[0]);
    await db.from("whatsapp_eventos").update({ processado_em: new Date().toISOString(), erro: null }).eq("id", id);
  } catch (e) {
    await db.from("whatsapp_eventos").update({ erro: String(e).slice(0, 300) }).eq("id", id);
  }
}

/** Id do lembrete que "CONFIRMAR"/"CANCELAR" responde: o citado ou o último do telefone com horário futuro. */
async function lembreteAberto(db: Admin, barbeariaId: string, tel: string) {
  const { data } = await db.from("lembretes").select("wa_message_id, agendamentos!inner(cliente_whatsapp, inicio, status)")
    .eq("barbearia_id", barbeariaId).eq("tipo", "confirmar").not("wa_message_id", "is", null)
    .eq("agendamentos.cliente_whatsapp", telefoneCanonico(tel)).in("agendamentos.status", ["pendente", "confirmado"])
    .gt("agendamentos.inicio", new Date().toISOString()).order("enviado_em", { ascending: false }).limit(1);
  return data?.[0]?.wa_message_id ?? null;
}

async function tratarMensagem(barbeariaId: string, m: MsgWA) {
  const db = await admin();
  const cfg = await configDa(db, barbeariaId);
  if (!cfg?.ativo) return;
  // Mensagem vinda do próprio número da barbearia: ignora para não entrar em loop.
  const proprio = (cfg.numero_exibicao ?? "").replace(/\D/g, "");
  if (proprio && m.from.replace(/\D/g, "") === proprio) return;
  // wa_id já vem com DDI: o "+" impede prefixar 55 em número estrangeiro; o banco gera a chave canônica.
  const tel = `+${m.from}`;
  const guardarWaId = (convId: string) => db.from("conversas").update({ wa_id: m.from }).eq("id", convId);

  // "PARAR": descadastra das mensagens automáticas (LGPD) e confirma
  const textoRecebido = m.text?.body ?? "";
  const { ehOptout } = await import("./automacoes");
  if (ehOptout(textoRecebido)) {
    await db.rpc("cliente_optout", { _barbearia_id: barbeariaId, _telefone: tel, _sair: true });
    await enviarWA(barbeariaId, m.from, "Pronto! Você não vai mais receber mensagens automáticas nossas. Para voltar, é só pedir aqui.");
    return;
  }

  // "ANIVERSÁRIO 15/03": o próprio número define/corrige a data
  const { lerAniversarioMensagem, MESES } = await import("./aniversario");
  const aniv = m.type === "text" ? lerAniversarioMensagem(textoRecebido) : null;
  if (aniv) {
    let txt = "Não entendi a data. Envie no formato ANIVERSÁRIO 15/03 (dia/mês).";
    if (aniv !== "invalido") {
      const { data: ok } = await db.rpc("ia_definir_aniversario", { _barbearia_id: barbeariaId, _telefone: tel, _dia: aniv.dia, _mes: aniv.mes });
      txt = ok ? `Anotado! Seu aniversário é ${aniv.dia} de ${MESES[aniv.mes - 1]}. Vamos lembrar de você nesse dia.`
        : "Ainda não encontrei seu cadastro. Ele é criado no seu primeiro agendamento; depois é só mandar de novo.";
    }
    await enviarWA(barbeariaId, m.from, txt);
    return;
  }

  // "MEUS PONTOS": saldo só para o próprio número (o WhatsApp comprova a posse dele)
  const { pedeSaldo, respostaSaldo } = await import("./fidelidade");
  if (m.type === "text" && pedeSaldo(textoRecebido)) {
    const { data } = await db.rpc("ia_fidelidade_saldo", { _barbearia_id: barbeariaId, _telefone: tel });
    const r = (data ?? { ativa: false }) as { ativa: boolean; nome?: string | null; saldo?: number | null; meta?: number; recompensa?: string };
    await enviarWA(barbeariaId, m.from, respostaSaldo(r));
    return;
  }

  // Resposta ao lembrete: só a palavra exata, para não confundir com a conversa com a IA
  const acao = /^\s*(confirmar|cancelar)\s*[.!]?\s*$/i.exec(textoRecebido)?.[1]?.toLowerCase();
  const lembrete = acao ? await lembreteAberto(db, barbeariaId, tel) : null;
  if (acao && lembrete) {
    const { data } = await db.rpc("wa_resposta_lembrete", { _barbearia_id: barbeariaId, _telefone: tel, _wa_contexto: lembrete, _acao: acao });
    const r = data as { ok: boolean; erro?: string; codigo?: string } | null;
    if (!r?.ok && r?.codigo === "fora_do_prazo") {
      // não cancela: responde com o prazo e passa para a equipe
      const motivo = "Pediu para cancelar fora do prazo";
      const { data: convId } = await db.rpc("wa_handoff", { _barbearia_id: barbeariaId, _telefone: tel, _motivo: motivo, _texto_cliente: textoRecebido });
      const txt = `${r.erro} Já avisei a equipe, que vai te responder por aqui.`;
      if (convId) await guardarWaId(convId as string);
      if (convId) await enviarEGravar(barbeariaId, convId as string, m.from, txt, "ia");
      else await enviarWA(barbeariaId, m.from, txt);
      await avisarDono(barbeariaId, { title: "Cliente pediu atendimento", body: `+${m.from} · ${motivo}`, url: "/painel/conversas", tag: `handoff-${m.from}` });
      return;
    }
    const txt = r?.ok
      ? acao === "cancelar" ? "Pronto, seu horário foi cancelado. Se quiser marcar outro, é só chamar." : "Horário confirmado! Te esperamos. ✂️"
      : (r?.erro ?? "Não consegui atualizar seu horário. Vou chamar a equipe.");
    await enviarWA(barbeariaId, m.from, txt);
    return;
  }

  // áudio transcrito segue como texto; a marca avisa o dono e o modelo de que pode haver erro de escuta
  const falado = m.type === "audio" ? m.text?.body : undefined;
  const texto = falado ? `(áudio) ${falado}` : m.type === "text" ? m.text?.body ?? "" : `[${m.type}]`;
  const r = await processarTurno({ barbeariaId, canal: "whatsapp", telefone: tel, texto: texto.slice(0, 1000), waMessageId: m.id, naoTexto: m.type !== "text" && !falado });
  if (!r.ok) {
    if (r.codigo === "cota" && r.resposta) await enviarWA(barbeariaId, m.from, r.resposta);
    if (r.codigo === "tamanho") await enviarWA(barbeariaId, m.from, "Sua mensagem ficou muito longa. Pode resumir em até 1000 caracteres?");
    return; // desativado, sem plano, duplicada ou limite: não responde
  }
  if (r.conversaId) await guardarWaId(r.conversaId);
  if (r.status === "humano" && !r.resposta) return; // equipe já foi avisada no handoff; o sino mostra a nova mensagem
  if (r.resposta && r.conversaId) {
    // a resposta já foi gravada pelo cérebro; envia e anota o id do WhatsApp nela
    const env = await enviarWA(barbeariaId, m.from, r.resposta.slice(0, 4000));
    const { data: ult } = await db.from("mensagens").select("id").eq("conversa_id", r.conversaId).eq("papel", "ia")
      .is("wa_saida_id", null).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (ult) await db.from("mensagens").update({ wa_saida_id: env.ok ? env.id : null, status_entrega: env.ok ? "aceita" : "falhou", erro_envio: env.ok ? null : env.erro }).eq("id", ult.id);
    if (!env.ok) throw new Error(`envio falhou: ${env.erro}`);
  }
}

/** Retoma eventos que ficaram sem processar (chamado pelo agendador). */
export async function processarPendentes(limite = 20) {
  const db = await admin();
  const { data } = await db.from("whatsapp_eventos").select("id").is("processado_em", null).lt("tentativas", 5)
    .lt("recebido_em", new Date(Date.now() - 60_000).toISOString())
    .order("tentativas").order("recebido_em").limit(limite);
  for (const e of data ?? []) await processarEvento(e.id);
  return data?.length ?? 0;
}

// ---------- lembretes ----------
export async function enviarLembretes() {
  const db = await admin();
  const { data: cfgs } = await db.from("whatsapp_config").select("barbearia_id, lembrete_horas").eq("ativo", true);
  let enviados = 0;
  for (const c of cfgs ?? []) {
    if (!(await conectadoWA(c.barbearia_id))) continue;
    // 1º lembrete (maior antecedência) aceita CONFIRMAR/CANCELAR; o 2º só avisa.
    const horas = [...(c.lembrete_horas ?? [])].sort((a, b) => b - a).slice(0, 2);
    const { data: barb } = await db.from("barbearias").select("nome").eq("id", c.barbearia_id).single();
    for (let i = 0; i < horas.length; i++) {
      const h = horas[i]!;
      const tipo = i === 0 ? "confirmar" : "aviso";
      const menor = horas[i + 1] ?? 0;
      const agora = Date.now();
      const { data: ags } = await db.from("agendamentos").select("id, cliente, cliente_whatsapp, data_hora, servicos(nome)")
        .eq("barbearia_id", c.barbearia_id).in("status", ["pendente", "confirmado"])
        .gt("inicio", new Date(agora + menor * 3600_000).toISOString()).lte("inicio", new Date(agora + h * 3600_000).toISOString());
      for (const a of ags ?? []) {
        if ((a.cliente_whatsapp ?? "").replace(/\D/g, "").length < 10) continue;
        // se o cliente já falou pelo WhatsApp, usa o wa_id original
        const { data: cv } = await db.from("conversas").select("wa_id").eq("barbearia_id", c.barbearia_id).eq("canal", "whatsapp")
          .eq("telefone", a.cliente_whatsapp).not("wa_id", "is", null).order("ultima_msg_em", { ascending: false }).limit(1).maybeSingle();
        // reserva antes de enviar: a trava única impede lembrete duplicado
        const { data: res } = await db.from("lembretes").upsert(
          { barbearia_id: c.barbearia_id, agendamento_id: a.id, horas: h, tipo, canal: "whatsapp", status: "enviando" },
          { onConflict: "agendamento_id,horas", ignoreDuplicates: true }).select("id");
        if (!res?.[0]) continue;
        const servico = (a.servicos as { nome?: string } | null)?.nome ?? "seu horário";
        const r = await enviarWA(c.barbearia_id, cv?.wa_id || a.cliente_whatsapp, textoWA(tipo === "confirmar" ? "lembrete" : "lembrete_aviso",
          [a.cliente.split(" ")[0] ?? a.cliente, barb?.nome ?? "", servico, `${a.data_hora.slice(8, 10)}/${a.data_hora.slice(5, 7)}`, a.data_hora.slice(11, 16)]));
        await db.from("lembretes").update(r.ok ? { status: "aceito", wa_message_id: r.id } : { status: "falhou", erro: r.erro }).eq("id", res[0].id);
        if (r.ok) enviados++;
        await pausaEntreEnvios();
      }
    }
  }
  return enviados;
}

// ---------- agendador ----------
/** Rodado pelo worker a cada 5 min: lembretes, automações, fidelidade e retenção. Uma falha não derruba as outras. */
export async function rodarAgendador() {
  const { processarAutomacoes, processarFidelidade, processarLembretesProgramados } = await import("./automacoes.server");
  const { processarCampanhas, processarListaEspera } = await import("./divulgacao.server");
  const db = await admin();
  for (const [nome, tarefa] of Object.entries({
    lembretes: enviarLembretes,
    automacoes: () => processarAutomacoes(),
    fidelidade: () => processarFidelidade(),
    programados: () => processarLembretesProgramados(),
    espera: () => processarListaEspera(),
    campanhas: () => processarCampanhas(),
    retencao: async () => { const { error } = await db.rpc("wa_limpar_retencao"); if (error) throw new Error(error.message); },
  })) await tarefa().catch((e) => console.error(`agendador/${nome}`, e));
}
