// Áudio do cliente vira texto para o Atendente IA. Só roda no servidor; o áudio não é guardado.
import { chaveIA } from "./chave-ia.server";

export const MODELO_TRANSCRICAO = process.env["OPENAI_TRANSCRIBE_MODEL"] || "gpt-transcribe";

/** Devolve o que foi falado, ou "" se não deu para entender. Nunca lança: quem chama segue sem o texto. */
export async function transcreverAudio(audio: Uint8Array): Promise<string> {
  try {
    const corpo = new FormData();
    corpo.set("model", MODELO_TRANSCRICAO);
    // as mensagens de voz do WhatsApp são ogg
    corpo.set("file", new Blob([new Uint8Array(audio)], { type: "audio/ogg" }), "audio.ogg");
    const r = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { authorization: `Bearer ${await chaveIA()}` },
      body: corpo,
      signal: AbortSignal.timeout(30_000),
    });
    if (!r.ok) throw new Error(`openai_${r.status}`);
    return (((await r.json()) as { text?: string }).text ?? "").trim();
  } catch (e) {
    console.error("transcrição falhou:", e instanceof Error ? e.message : "erro");
    return "";
  }
}
