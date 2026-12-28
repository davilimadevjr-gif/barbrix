/** Sessão do cliente final: assinada pelo servidor, sem usuário no banco. */
export interface SessaoCliente {
  slug: string;
  telefone: string;
}

const DURACAO = 30 * 24 * 60 * 60;
const txt = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

async function chave(segredo: string) {
  if (segredo.length < 32) throw new Error("Configuração do servidor incompleta");
  return crypto.subtle.importKey("raw", txt.encode(segredo), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

/** HMAC com prefixo por finalidade, para um valor nunca servir no lugar de outro. */
export async function assinar(segredo: string, finalidade: string, valor: string) {
  return hex(await crypto.subtle.sign("HMAC", await chave(segredo), txt.encode(`${finalidade}:${valor}`)));
}

export async function criarSessao(segredo: string, s: SessaoCliente, agora = Date.now()) {
  const corpo = encodeURIComponent(JSON.stringify([s.slug, s.telefone, Math.floor(agora / 1000) + DURACAO]));
  return `${corpo}~${await assinar(segredo, "sessao-cliente", corpo)}`;
}

export async function lerSessao(segredo: string, token: string, agora = Date.now()): Promise<SessaoCliente | null> {
  const [corpo, assinatura, ...resto] = token.split("~");
  if (!corpo || !assinatura || resto.length || !/^[0-9a-f]{64}$/.test(assinatura)) return null;
  const bytes = Uint8Array.from(assinatura.match(/../g)!, (x) => parseInt(x, 16));
  if (!(await crypto.subtle.verify("HMAC", await chave(segredo), bytes, txt.encode(`sessao-cliente:${corpo}`)))) return null;
  const [slug, telefone, expira] = JSON.parse(decodeURIComponent(corpo)) as [string, string, number];
  return expira * 1000 > agora ? { slug, telefone } : null;
}
