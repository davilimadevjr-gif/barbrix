// Chave da OpenAI: a cadastrada no painel adm vale mais que a do .env. Só no servidor.
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

export const MODELO_IA = process.env["OPENAI_MODEL"] || "gpt-4.1-mini";

// A cifra deriva da chave de serviço, que fica fora do banco: um backup vazado não revela a chave da OpenAI.
// Se a SUPABASE_SERVICE_ROLE_KEY mudar, é preciso cadastrar a chave de novo.
const segredo = () => {
  const base = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!base) throw new Error("SUPABASE_SERVICE_ROLE_KEY ausente");
  return Buffer.from(hkdfSync("sha256", base, "", "marrqa-provedor-ia", 32));
};

export function cifrar(texto: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", segredo(), iv);
  const corpo = Buffer.concat([c.update(texto, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), corpo]).toString("base64");
}

export function decifrar(cifrado: string) {
  const b = Buffer.from(cifrado, "base64");
  const d = createDecipheriv("aes-256-gcm", segredo(), b.subarray(0, 12), { authTagLength: 16 });
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
}

let guardada: { chave: string; ate: number } | null = null;
export const esquecerChaveIA = () => { guardada = null; };

/** O site e o worker são processos separados: uma chave nova vale nos dois em até 1 minuto. */
export async function chaveIA(): Promise<string> {
  if (guardada && guardada.ate > Date.now()) return guardada.chave;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.from("provedor_ia" as never).select("chave_cifrada").eq("provedor", "openai").maybeSingle();
  if (error) throw new Error(`provedor_ia: ${error.message}`);
  const linha = data as { chave_cifrada: string } | null;
  const chave = linha ? decifrar(linha.chave_cifrada) : process.env["OPENAI_API_KEY"];
  if (!chave) throw new Error("Chave da OpenAI não cadastrada");
  guardada = { chave, ate: Date.now() + 60_000 };
  return chave;
}
