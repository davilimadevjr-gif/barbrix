import { createServerFn } from "@tanstack/react-start";

const b64url = (buf: ArrayBuffer | Uint8Array) => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

async function tokenVapid(endpoint: string) {
  const jwk = JSON.parse(process.env["VAPID_PRIVATE_JWK"]!) as JsonWebKey;
  const chave = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  const origem = new URL(endpoint).origin;
  const header = b64url(new TextEncoder().encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const payload = b64url(
    new TextEncoder().encode(
      JSON.stringify({
        aud: origem,
        exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
        sub: process.env["VAPID_SUBJECT"] ?? "mailto:admin@barbrix.app",
      }),
    ),
  );
  const assinatura = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    chave,
    new TextEncoder().encode(`${header}.${payload}`),
  );
  return `${header}.${payload}.${b64url(assinatura)}`;
}

export const chavePublicaPush = createServerFn({ method: "GET" }).handler(async () => ({
  chave: process.env["VAPID_PUBLIC_KEY"] ?? "",
}));

/** Avisa os aparelhos do admin que chegou um novo agendamento (push sem conteúdo sensível). */
// Uso interno do servidor: o id da barbearia vem do banco, nunca do navegador.
const enc = (t: string) => new TextEncoder().encode(t);
const juntar = (...partes: Uint8Array[]) => {
  const r = new Uint8Array(partes.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of partes) { r.set(p, o); o += p.length; }
  return r;
};
const deB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (s.length % 4)) % 4)), (c) => c.charCodeAt(0));
async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, bytes: number) {
  const k = await crypto.subtle.importKey("raw", ikm as BufferSource, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: salt as BufferSource, info: info as BufferSource }, k, bytes * 8));
}
/** Cifra o conteúdo do push (RFC 8291, aes128gcm) para o aparelho inscrito. */
export async function cifrarPush(p256dh: string, auth: string, texto: string) {
  const ua = deB64url(p256dh);
  const par = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
  const pub = new Uint8Array((await crypto.subtle.exportKey("raw", par.publicKey)) as ArrayBuffer);
  const uaKey = await crypto.subtle.importKey("raw", ua as BufferSource, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const segredo = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey } as EcdhKeyDeriveParams, par.privateKey, 256));
  const ikm = await hkdf(deB64url(auth), segredo, juntar(enc("WebPush: info\0"), ua, pub), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc("Content-Encoding: nonce\0"), 12);
  const k = await crypto.subtle.importKey("raw", cek as BufferSource, "AES-GCM", false, ["encrypt"]);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce as BufferSource }, k, juntar(enc(texto), new Uint8Array([2])) as BufferSource));
  return juntar(salt, new Uint8Array([0, 0, 16, 0, 65]), pub, ct);
}

export interface AvisoPush { title: string; body: string; url?: string; tag?: string }

export async function enviarPushBarbearia(barbeariaId: string, aviso?: AvisoPush) {
  const data = { barbearia_id: barbeariaId };
  {
    const publica = process.env["VAPID_PUBLIC_KEY"];
    if (!publica || !process.env["VAPID_PRIVATE_JWK"]) return { enviados: 0 };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: inscricoes } = await supabaseAdmin
      .from("push_inscricoes")
      .select("endpoint, p256dh, auth")
      .eq("barbearia_id", data.barbearia_id);

    let enviados = 0;
    for (const i of inscricoes ?? []) {
      try {
        const jwt = await tokenVapid(i.endpoint);
        const corpo = aviso && i.p256dh && i.auth ? await cifrarPush(i.p256dh, i.auth, JSON.stringify(aviso)) : null;
        const r = await fetch(i.endpoint, {
          method: "POST",
          headers: corpo
            ? { TTL: "600", Authorization: `vapid t=${jwt}, k=${publica}`, "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream" }
            : { TTL: "120", Authorization: `vapid t=${jwt}, k=${publica}`, "Content-Length": "0" },
          body: corpo,
        });
        if (r.status === 404 || r.status === 410) {
          await supabaseAdmin.from("push_inscricoes").delete().eq("endpoint", i.endpoint);
        } else if (r.ok) {
          enviados++;
        }
      } catch {
        // um aparelho com problema não pode derrubar os demais
      }
    }
    return { enviados };
  }
}
