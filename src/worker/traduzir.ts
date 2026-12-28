import { getContentType, isJidGroup, isLidUser, isPnUser, jidDecode, normalizeMessageContent, type WAMessage } from "baileys";
import type { MsgWA } from "@/lib/whatsapp.server";

const TIPOS: Record<string, string> = {
  conversation: "text", extendedTextMessage: "text", imageMessage: "image", videoMessage: "video", audioMessage: "audio",
  documentMessage: "document", stickerMessage: "sticker", locationMessage: "location", contactMessage: "contact",
};
const IDADE_MAXIMA_S = 6 * 3600; // o que chegou com o worker parado há mais tempo não é respondido

/** Converte a mensagem do Baileys. null = não é conversa individual com conteúdo (grupo, status, reação, recibo…). */
export async function traduzir(m: WAMessage, telefoneDoLid: (lid: string) => Promise<string | null>, agoraS = Date.now() / 1000): Promise<MsgWA | null> {
  const jid = m.key.remoteJid;
  if (!jid || !m.key.id || isJidGroup(jid) || agoraS - Number(m.messageTimestamp ?? 0) > IDADE_MAXIMA_S) return null;
  // o WhatsApp pode mandar um id anônimo (LID) no lugar do telefone
  const pn = isPnUser(jid) ? jid : isLidUser(jid) ? (m.key.remoteJidAlt ?? (await telefoneDoLid(jid))) : null;
  const from = pn && isPnUser(pn) ? jidDecode(pn)?.user : null;
  if (!from) return null;
  const c = normalizeMessageContent(m.message);
  const chave = getContentType(c);
  const type = chave && TIPOS[chave];
  if (!c || !type) return null;
  const body = c.conversation ?? c.extendedTextMessage?.text ?? "";
  if (type === "text" && !body.trim()) return null;
  const segundos = c.audioMessage?.seconds;
  return { id: m.key.id, from, type, ...(type === "text" ? { text: { body } } : {}), ...(segundos ? { segundos } : {}) };
}
