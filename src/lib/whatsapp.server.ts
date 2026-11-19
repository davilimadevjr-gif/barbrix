// WhatsApp Cloud API (Meta) por barbearia. Só roda no servidor.
// Cada barbearia tem o próprio número; o tenant é encontrado pelo phone_number_id do payload.
import { processarTurno } from "./atendente.server";

type Admin = Awaited<typeof import("@/integrations/supabase/client.server")>["supabaseAdmin"];
const admin = async (): Promise<Admin> => (await import("@/integrations/supabase/client.server")).supabaseAdmin;

export const versaoGraph = () => process.env["WHATSAPP_GRAPH_VERSION"] ?? "v21.0";
const AVISO_LGPD =
  "Olá! Eu sou o assistente virtual da barbearia. Você pode pedir para falar com uma pessoa da equipe a qualquer momento.";
const SO_TEXTO = "Por enquanto eu só consigo ler mensagens de texto. Pode escrever o que precisa? 🙂";

// ---------- cofre do token ----------
async function chave() {
  const s = process.env["WHATSAPP_CRYPTO_KEY"];
  if (!s) throw new Error("Configuração do servidor incompleta");
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return crypto.subtle.importKey("raw", h, "AES-GCM", false, ["encrypt", "decrypt"]);
}
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const deB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function cifrar(texto: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await chave(), new TextEncoder().encode(texto)));
  return `v1.${b64(iv)}.${b64(c)}`;
}
export async function decifrar(v: string) {
  const [, iv, c] = v.split(".");
  const p = await crypto.subtle.decrypt({ name: "AES-GCM", iv: deB64(iv!) }, await chave(), deB64(c!));
  return new TextDecoder().decode(p);
}

// ---------- assinatura do webhook ----------
export async function assinaturaValida(corpo: string, cabecalho: string | null) {
  const segredo = process.env["WHATSAPP_APP_SECRET"];
  if (!segredo || !cabecalho?.startsWith("sha256=")) return false;
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(segredo), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const esperado = [...new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(corpo)))]
    .map((b) => b.toString(16).padStart(2, "0")).join("");
  const recebido = cabecalho.slice(7).toLowerCase();
  if (recebido.length !== esperado.length) return false;
  let dif = 0;
  for (let i = 0; i < esperado.length; i++) dif |= esperado.charCodeAt(i) ^ recebido.charCodeAt(i);
  return dif === 0;
}

// ---------- Graph API ----------
export async function chamarGraph(token: string, caminho: string, init?: { method?: string; body?: unknown }) {
  let ultimo = { ok: false, status: 0, corpo: {} as Record<string, unknown> };
  for (let t = 0; t < 3; t++) {
    try {
      const r = await fetch(`https://graph.facebook.com/${versaoGraph()}/${caminho}`, {
        method: init?.method ?? "GET",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: init?.body ? JSON.stringify(init.body) : null,
        signal: AbortSignal.timeout(10_000),
      });
      const corpo = (await r.json().catch(() => ({}))) as Record<string, unknown>;
      ultimo = { ok: r.ok, status: r.status, corpo };
      if (r.ok || (r.status < 500 && r.status !== 429)) return ultimo;
    } catch (e) {
      ultimo = { ok: false, status: 0, corpo: { error: { message: String(e) } } };
    }
    await new Promise((res) => setTimeout(res, 400 * 2 ** t));
  }
  return ultimo;
}
const erroDe = (c: Record<string, unknown>) => ((c["error"] as { message?: string } | undefined)?.message ?? "Falha no WhatsApp").slice(0, 300);

async function configDa(db: Admin, barbeariaId: string) {
  const { data } = await db.from("whatsapp_config").select("*").eq("barbearia_id", barbeariaId).maybeSingle();
  return data;
}

/** Envia e devolve o id da Meta. Falhas ficam registradas na mensagem/lembrete por quem chamou. */
export async function enviarWA(barbeariaId: string, para: string, conteudo: Record<string, unknown>) {
  const db = await admin();
  const cfg = await configDa(db, barbeariaId);
  if (!cfg) return { ok: false as const, erro: "WhatsApp não conectado." };
  const token = await decifrar(cfg.token_cifrado);
  const r = await chamarGraph(token, `${cfg.phone_number_id}/messages`, {
    method: "POST",
    body: { messaging_product: "whatsapp", to: para.replace(/\D/g, ""), ...conteudo },
  });
  if (!r.ok) {
    await db.from("whatsapp_config").update({ ultimo_erro: erroDe(r.corpo) }).eq("barbearia_id", barbeariaId);
    return { ok: false as const, erro: erroDe(r.corpo) };
  }
  const id = (r.corpo["messages"] as { id: string }[] | undefined)?.[0]?.id;
  return { ok: true as const, id };
}

/** Envia texto e grava como mensagem da conversa (ia/humano) com id e status de entrega. */
export async function enviarEGravar(barbeariaId: string, conversaId: string, tel: string, texto: string, papel: "ia" | "humano") {
  const db = await admin();
  const r = await enviarWA(barbeariaId, tel, { type: "text", text: { body: texto.slice(0, 4000), preview_url: true } });
  await db.from("mensagens").insert({
    conversa_id: conversaId, barbearia_id: barbeariaId, papel, conteudo: texto.slice(0, 4000),
    wa_saida_id: r.ok ? (r.id ?? null) : null, status_entrega: r.ok ? "aceita" : "falhou", erro_envio: r.ok ? null : r.erro,
  });
  await db.from("conversas").update({ ultima_msg_em: new Date().toISOString() }).eq("id", conversaId);
  return r;
}

async function avisarDono(barbeariaId: string) {
  const { enviarPushBarbearia } = await import("./push.functions");
  await enviarPushBarbearia(barbeariaId).catch(() => {});
}

// ---------- inbox ----------
interface MsgMeta {
  id: string; from: string; type: string;
  text?: { body: string };
  button?: { payload?: string; text?: string };
  interactive?: { button_reply?: { id: string; title: string } };
  context?: { id?: string };
}
interface StatusMeta { id: string; status: string; recipient_id: string; errors?: { title?: string; message?: string }[] }

/** Guarda cada mensagem/status do POST como uma linha (dedupe pela chave única). Devolve ids a processar. */
export async function guardarEventos(payload: Record<string, unknown>) {
  const db = await admin();
  const ids: string[] = [];
  const entradas = (payload["entry"] as { changes?: { field: string; value: Record<string, unknown> }[] }[] | undefined) ?? [];
  for (const e of entradas)
    for (const ch of e.changes ?? []) {
      const v = ch.value ?? {};
      const pnid = (v["metadata"] as { phone_number_id?: string } | undefined)?.phone_number_id ?? null;
      const { data: cfg } = pnid
        ? await db.from("whatsapp_config").select("barbearia_id").eq("phone_number_id", pnid).maybeSingle()
        : { data: null };
      const itens: [string, string, unknown][] = [
        ...((v["messages"] as MsgMeta[] | undefined) ?? []).map((m) => [`msg:${m.id}`, "mensagem", { ...v, messages: [m], statuses: undefined }] as [string, string, unknown]),
        ...((v["statuses"] as StatusMeta[] | undefined) ?? []).map((s) => [`st:${s.id}:${s.status}`, "status", { ...v, statuses: [s], messages: undefined }] as [string, string, unknown]),
      ];
      for (const [chave, tipo, p] of itens) {
        const { data, error } = await db.from("whatsapp_eventos")
          .upsert({ chave, tipo, phone_number_id: pnid, barbearia_id: cfg?.barbearia_id ?? null, payload: p as never }, { onConflict: "chave", ignoreDuplicates: true })
          .select("id");
        if (error) throw new Error("falha ao guardar evento");
        if (data?.[0]) ids.push(data[0].id); // duplicado volta vazio: a Meta reenviou
      }
    }
  return ids;
}

const ORDEM: Record<string, number> = { aceita: 0, sent: 1, delivered: 2, read: 3, failed: 4 };

export async function processarEvento(id: string) {
  const db = await admin();
  const { data: ev } = await db.from("whatsapp_eventos").select("*").eq("id", id).maybeSingle();
  if (!ev || ev.processado_em) return;
  await db.from("whatsapp_eventos").update({ tentativas: ev.tentativas + 1 }).eq("id", id);
  try {
    const v = ev.payload as Record<string, unknown>;
    if (ev.tipo === "status") {
      const s = (v["statuses"] as StatusMeta[])[0]!;
      const { data: m } = await db.from("mensagens").select("id, status_entrega").eq("wa_saida_id", s.id).maybeSingle();
      if (m && (ORDEM[s.status] ?? 0) > (ORDEM[m.status_entrega ?? "aceita"] ?? 0))
        await db.from("mensagens").update({ status_entrega: s.status, erro_envio: s.errors?.[0]?.message ?? s.errors?.[0]?.title ?? null }).eq("id", m.id);
      await db.from("lembretes").update({ status: s.status, erro: s.errors?.[0]?.message ?? null }).eq("wa_message_id", s.id).neq("status", "read");
    } else if (ev.barbearia_id) {
      await tratarMensagem(ev.barbearia_id, (v["messages"] as MsgMeta[])[0]!);
    }
    await db.from("whatsapp_eventos").update({ processado_em: new Date().toISOString(), erro: null }).eq("id", id);
  } catch (e) {
    await db.from("whatsapp_eventos").update({ erro: String(e).slice(0, 300) }).eq("id", id);
  }
}

async function tratarMensagem(barbeariaId: string, m: MsgMeta) {
  const db = await admin();
  const cfg = await configDa(db, barbeariaId);
  if (!cfg?.ativo) return;

  // Botões do lembrete (Confirmar / Cancelar)
  const botao = m.button?.payload ?? m.button?.text ?? m.interactive?.button_reply?.id;
  if (botao && m.context?.id) {
    const acao = /cancel/i.test(botao) ? "cancelar" : "confirmar";
    const { data } = await db.rpc("wa_resposta_lembrete", { _barbearia_id: barbeariaId, _telefone: m.from, _wa_contexto: m.context.id, _acao: acao });
    const r = data as { ok: boolean; erro?: string } | null;
    const txt = r?.ok
      ? acao === "cancelar" ? "Pronto, seu horário foi cancelado. Se quiser marcar outro, é só chamar." : "Horário confirmado! Te esperamos. ✂️"
      : (r?.erro ?? "Não consegui atualizar seu horário. Vou chamar a equipe.");
    await enviarWA(barbeariaId, m.from, { type: "text", text: { body: txt } });
    return;
  }

  const texto = m.type === "text" ? m.text?.body ?? "" : `[${m.type}]`;
  const r = await processarTurno({ barbeariaId, canal: "whatsapp", telefone: m.from, texto: texto.slice(0, 1000), waMessageId: m.id });
  if (!r.ok) {
    if (r.codigo === "cota" && r.resposta) await enviarWA(barbeariaId, m.from, { type: "text", text: { body: r.resposta } });
    if (r.codigo === "tamanho") await enviarWA(barbeariaId, m.from, { type: "text", text: { body: "Sua mensagem ficou muito longa. Pode resumir em até 1000 caracteres?" } });
    return; // desativado, sem plano, duplicada ou limite: não responde
  }
  if (r.status === "humano" && !r.resposta) { await avisarDono(barbeariaId); return; }
  if (r.nova && r.conversaId) await enviarEGravar(barbeariaId, r.conversaId, m.from, AVISO_LGPD, "ia");
  if (m.type !== "text" && r.conversaId) { await enviarEGravar(barbeariaId, r.conversaId, m.from, SO_TEXTO, "ia"); return; }
  if (r.resposta && r.conversaId) {
    // a resposta já foi gravada pelo cérebro; envia e anota o id da Meta nela
    const env = await enviarWA(barbeariaId, m.from, { type: "text", text: { body: r.resposta.slice(0, 4000), preview_url: true } });
    const { data: ult } = await db.from("mensagens").select("id").eq("conversa_id", r.conversaId).eq("papel", "ia")
      .is("wa_saida_id", null).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (ult) await db.from("mensagens").update({ wa_saida_id: env.ok ? (env.id ?? null) : null, status_entrega: env.ok ? "aceita" : "falhou", erro_envio: env.ok ? null : env.erro }).eq("id", ult.id);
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
  const { data: cfgs } = await db.from("whatsapp_config").select("barbearia_id, lembrete_horas, template_lembrete, idioma_template").eq("ativo", true);
  let enviados = 0;
  for (const c of cfgs ?? []) {
    const horas = [...(c.lembrete_horas ?? [])].sort((a, b) => b - a);
    const { data: barb } = await db.from("barbearias").select("nome").eq("id", c.barbearia_id).single();
    for (let i = 0; i < horas.length; i++) {
      const h = horas[i]!;
      const menor = horas[i + 1] ?? 0;
      const agora = Date.now();
      const { data: ags } = await db.from("agendamentos").select("id, cliente, cliente_whatsapp, data_hora, servicos(nome)")
        .eq("barbearia_id", c.barbearia_id).in("status", ["pendente", "confirmado"])
        .gt("inicio", new Date(agora + menor * 3600_000).toISOString()).lte("inicio", new Date(agora + h * 3600_000).toISOString());
      for (const a of ags ?? []) {
        if ((a.cliente_whatsapp ?? "").replace(/\D/g, "").length < 10) continue;
        // reserva antes de enviar: a trava única impede lembrete duplicado
        const { data: res } = await db.from("lembretes").upsert(
          { barbearia_id: c.barbearia_id, agendamento_id: a.id, horas: h, canal: "whatsapp", status: "enviando" },
          { onConflict: "agendamento_id,horas", ignoreDuplicates: true }).select("id");
        if (!res?.[0]) continue;
        const servico = (a.servicos as { nome?: string } | null)?.nome ?? "seu horário";
        const r = await enviarWA(c.barbearia_id, a.cliente_whatsapp, {
          type: "template",
          template: {
            name: c.template_lembrete, language: { code: c.idioma_template },
            components: [{ type: "body", parameters: [a.cliente.split(" ")[0] ?? a.cliente, barb?.nome ?? "", servico, `${a.data_hora.slice(8, 10)}/${a.data_hora.slice(5, 7)}`, a.data_hora.slice(11, 16)].map((t) => ({ type: "text", text: t })) }],
          },
        });
        await db.from("lembretes").update(r.ok ? { status: "aceito", wa_message_id: r.id ?? null } : { status: "falhou", erro: r.erro }).eq("id", res[0].id);
        if (r.ok) enviados++;
      }
    }
  }
  return enviados;
}
