// Uma sessão Baileys por barbearia. Não conhece banco nem regras: avisa por callbacks.
import { mkdir, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import makeWASocket, {
  DisconnectReason, downloadMediaMessage, generateMessageIDV2, jidDecode, makeCacheableSignalKeyStore, proto, useMultiFileAuthState, type WASocket,
} from "baileys";
import pino from "pino";
import type { EnvioWA, EstadoWA, MsgWA } from "@/lib/whatsapp.server";
import { traduzir } from "./traduzir";

export interface Eventos {
  /** `baixarAudio` só vem em mensagem de voz do cliente; baixa quando chamado. */
  mensagem(id: string, m: MsgWA, baixarAudio?: () => Promise<Uint8Array>): Promise<void>;
  /** Mensagem enviada pelo dono no próprio celular. */
  respostaPeloCelular(id: string, m: MsgWA): Promise<void>;
  entrega(id: string, mensagemId: string, status: "sent" | "delivered" | "read" | "failed"): Promise<void>;
  conectou(id: string, numero: string): Promise<{ ok: boolean; erro?: string }>;
  desconectou(id: string, motivo: string): Promise<void>;
}

interface Sessao extends EstadoWA {
  sock?: WASocket;
  quedas: number;
  timer?: ReturnType<typeof setTimeout>;
  jids: Map<string, string>;
  /** Enviadas pelo worker: distingue da resposta do dono e serve ao reenvio pedido pelo WhatsApp. */
  enviadas: Map<string, string>;
}

const log = pino({ level: process.env["WHATSAPP_LOG"] ?? "warn" });
const STATUS = new Map<number, "sent" | "delivered" | "read" | "failed">([
  [proto.WebMessageInfo.Status.ERROR, "failed"], [proto.WebMessageInfo.Status.SERVER_ACK, "sent"],
  [proto.WebMessageInfo.Status.DELIVERY_ACK, "delivered"], [proto.WebMessageInfo.Status.READ, "read"], [proto.WebMessageInfo.Status.PLAYED, "read"],
]);
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export function criarSessoes(raiz: string, ev: Eventos) {
  const sessoes = new Map<string, Sessao>();
  const filas = new Map<string, Promise<void>>();
  // Limite conhecido: credenciais em disco; serve para uma VPS só. Para várias máquinas, guardar no Postgres.
  const pasta = (id: string) => join(raiz, id);

  /** Mensagens do mesmo contato em ordem, contatos diferentes em paralelo. */
  const enfileirar = (chave: string, tarefa: () => Promise<void>) => {
    const p = (filas.get(chave) ?? Promise.resolve()).then(tarefa).catch((e) => console.error("whatsapp", chave.slice(0, 8), e));
    filas.set(chave, p);
    void p.then(() => { if (filas.get(chave) === p) filas.delete(chave); });
  };

  const encerrar = async (id: string, s: Sessao, motivo?: string) => {
    clearTimeout(s.timer);
    const sock = s.sock;
    delete s.sock; delete s.qr;
    s.status = "desconectado";
    if (motivo) s.erro = motivo; else delete s.erro;
    sock?.end(undefined);
    await rm(pasta(id), { recursive: true, force: true });
  };

  async function abrir(id: string, s: Sessao) {
    await mkdir(pasta(id), { recursive: true, mode: 0o700 });
    // eslint-disable-next-line react-hooks/rules-of-hooks -- não é um hook do React
    const { state, saveCreds } = await useMultiFileAuthState(pasta(id));
    const sock = makeWASocket({
      auth: { creds: state.creds, keys: makeCacheableSignalKeyStore(state.keys, log) },
      logger: log,
      browser: ["Marrqa", "Chrome", "1.0"],
      markOnlineOnConnect: false, // mantém as notificações no celular do dono
      syncFullHistory: false, // o histórico recente ainda vem (traz o mapa LID → telefone), mas não é gravado
      getMessage: async (k) => { const t = k.id && s.enviadas.get(k.id); return t ? { conversation: t } : undefined; },
    });
    s.sock = sock;
    const atual = () => s.sock === sock;

    sock.ev.on("creds.update", () => { if (atual()) void saveCreds(); });

    sock.ev.on("connection.update", ({ connection, lastDisconnect, qr }) => {
      if (!atual()) return;
      if (qr) { s.status = "qr"; s.qr = qr; }
      if (connection === "open") {
        const numero = jidDecode(sock.user?.id)?.user ?? "";
        s.status = "conectado"; s.numero = numero; s.quedas = 0;
        delete s.qr; delete s.erro;
        void ev.conectou(id, numero).then(async (r) => {
          if (r.ok || !atual()) return;
          await sock.logout().catch(() => {});
          await encerrar(id, s, r.erro);
        }).catch((e) => console.error("whatsapp conectou", id, e));
      }
      if (connection === "close") {
        const codigo = (lastDisconnect?.error as { output?: { statusCode?: number } } | undefined)?.output?.statusCode;
        const pareada = !!state.creds.me;
        delete s.qr;
        if (codigo === DisconnectReason.restartRequired) { s.status = "conectando"; void abrir(id, s).catch((e) => cair(id, s, e)); return; }
        if (!pareada) { void encerrar(id, s, "O QR Code expirou. Gere outro."); return; }
        const fim = codigo === DisconnectReason.loggedOut ? "O WhatsApp foi desconectado pelo celular. Leia o QR Code de novo."
          : codigo === DisconnectReason.forbidden ? "O WhatsApp bloqueou este número."
          : codigo === DisconnectReason.badSession ? "A sessão do WhatsApp ficou inválida. Leia o QR Code de novo." : null;
        if (fim) { void encerrar(id, s, fim).then(() => ev.desconectou(id, fim)).catch((e) => console.error("whatsapp", id, e)); return; }
        cair(id, s, lastDisconnect?.error);
      }
    });

    sock.ev.on("messages.upsert", ({ messages }) => {
      for (const m of messages) {
        const mid = m.key.id;
        if (!mid || s.enviadas.has(mid)) continue;
        enfileirar(`${id}:${m.key.remoteJid}`, async () => {
          const t = await traduzir(m, (lid) => sock.signalRepository.lidMapping.getPNForLID(lid));
          if (!t) return;
          s.jids.set(t.from, m.key.remoteJid!);
          const baixarAudio = t.type === "audio"
            ? () => downloadMediaMessage(m, "buffer", {}, { logger: log, reuploadRequest: sock.updateMediaMessage })
            : undefined;
          await (m.key.fromMe ? ev.respostaPeloCelular(id, t) : ev.mensagem(id, t, baixarAudio));
        });
      }
    });

    sock.ev.on("messages.update", (l) => {
      for (const { key, update } of l) {
        const st = update.status == null ? undefined : STATUS.get(update.status);
        if (key.fromMe && key.id && st) void ev.entrega(id, key.id, st).catch((e) => console.error("whatsapp entrega", e));
      }
    });
  }

  /** Queda de rede: tenta de novo com espera crescente (até 1 min). */
  function cair(id: string, s: Sessao, e: unknown) {
    s.status = "conectando";
    const espera = Math.min(60_000, 1000 * 2 ** s.quedas++);
    log.warn({ id, espera, erro: String(e) }, "sessão caiu; reconectando");
    s.timer = setTimeout(() => { void abrir(id, s).catch((x) => cair(id, s, x)); }, espera);
  }

  return {
    estado(id: string): EstadoWA {
      const { status, qr, numero, erro } = sessoes.get(id) ?? { status: "desconectado" as const };
      return { status, ...(qr && { qr }), ...(numero && { numero }), ...(erro && { erro }) };
    },

    async conectar(id: string) {
      if (!UUID.test(id)) throw new Error("id inválido");
      const s = sessoes.get(id);
      if (s && s.status !== "desconectado") return;
      const nova: Sessao = { status: "conectando", quedas: 0, jids: new Map(), enviadas: new Map() };
      sessoes.set(id, nova); // antes do await: dois cliques não abrem duas sessões
      await abrir(id, nova).catch((e) => { sessoes.delete(id); throw e; });
    },

    /** Sai do WhatsApp (some de "Aparelhos conectados") e apaga as credenciais. */
    async desconectar(id: string) {
      const s = sessoes.get(id);
      if (!s) return;
      const sock = s.sock;
      if (s.status === "conectado") { delete s.sock; await sock?.logout().catch(() => {}); }
      await encerrar(id, s);
      sessoes.delete(id);
    },

    async enviar(id: string, para: string, texto: string): Promise<EnvioWA> {
      const s = sessoes.get(id);
      if (s?.status !== "conectado" || !s.sock) return { ok: false, erro: "WhatsApp não conectado." };
      try {
        let jid = s.jids.get(para);
        if (!jid) {
          // resolve o cadastro real do número (com ou sem o nono dígito)
          const r = (await s.sock.onWhatsApp(para))?.[0];
          if (!r?.exists) return { ok: false, erro: "Este número não tem WhatsApp." };
          jid = r.jid;
          s.jids.set(para, jid);
        }
        const messageId = generateMessageIDV2(s.sock.user?.id);
        s.enviadas.set(messageId, texto);
        if (s.enviadas.size > 1000) s.enviadas.delete(s.enviadas.keys().next().value!);
        await s.sock.sendMessage(jid, { text: texto }, { messageId });
        return { ok: true, id: messageId };
      } catch (e) {
        return { ok: false, erro: String(e instanceof Error ? e.message : e).slice(0, 300) };
      }
    },

    /** Reabre no início as sessões já pareadas. */
    async retomar() {
      const ids = (await readdir(raiz).catch(() => [])).filter((n) => UUID.test(n));
      for (const id of ids) await this.conectar(id).catch((e) => console.error("whatsapp retomar", id, e));
      return ids.length;
    },

    /** Fecha as conexões sem sair do WhatsApp. */
    fechar() {
      for (const s of sessoes.values()) { clearTimeout(s.timer); const k = s.sock; delete s.sock; k?.end(undefined); }
    },
  };
}
