import { describe, expect, it } from "vitest";
import type { WAMessage } from "baileys";
import { traduzir } from "../src/worker/traduzir";

const agora = 1_800_000_000;
const msg = (remoteJid: string, message: object, extra: object = {}, t = agora) =>
  ({ key: { remoteJid, id: "ABC", fromMe: false, ...extra }, message, messageTimestamp: t }) as unknown as WAMessage;
const semLid = async () => null;
const oi = { conversation: "Oi" };

describe("mensagem do Baileys → atendente", () => {
  it("texto de conversa individual", async () => {
    expect(await traduzir(msg("558599683515@s.whatsapp.net", oi), semLid, agora)).toEqual({ id: "ABC", from: "558599683515", type: "text", text: { body: "Oi" } });
    expect((await traduzir(msg("558599683515@s.whatsapp.net", { ephemeralMessage: { message: { extendedTextMessage: { text: "Olá" } } } }), semLid, agora))?.text?.body).toBe("Olá");
  });
  it("id anônimo (LID) vira telefone; sem telefone é ignorado", async () => {
    expect((await traduzir(msg("99@lid", oi, { remoteJidAlt: "558599683515@s.whatsapp.net" }), semLid, agora))?.from).toBe("558599683515");
    expect((await traduzir(msg("99@lid", oi), async () => "558599683515:0@s.whatsapp.net", agora))?.from).toBe("558599683515");
    expect(await traduzir(msg("99@lid", oi), semLid, agora)).toBeNull();
  });
  it("ignora grupo, status, reação e mensagem antiga", async () => {
    expect(await traduzir(msg("1-2@g.us", oi), semLid, agora)).toBeNull();
    expect(await traduzir(msg("status@broadcast", oi), semLid, agora)).toBeNull();
    expect(await traduzir(msg("558599683515@s.whatsapp.net", { reactionMessage: { text: "👍" } }), semLid, agora)).toBeNull();
    expect(await traduzir(msg("558599683515@s.whatsapp.net", oi, {}, agora - 7 * 3600), semLid, agora)).toBeNull();
  });
  it("áudio chega sem texto", async () => {
    expect(await traduzir(msg("558599683515@s.whatsapp.net", { audioMessage: {} }), semLid, agora)).toEqual({ id: "ABC", from: "558599683515", type: "audio" });
    expect(await traduzir(msg("558599683515@s.whatsapp.net", { audioMessage: { seconds: 12 } }), semLid, agora)).toMatchObject({ type: "audio", segundos: 12 });
  });
});
