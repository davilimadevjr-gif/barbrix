import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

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
export const avisarNovoAgendamento = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ barbearia_id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const publica = process.env["VAPID_PUBLIC_KEY"];
    if (!publica || !process.env["VAPID_PRIVATE_JWK"]) return { enviados: 0 };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: inscricoes } = await supabaseAdmin
      .from("push_inscricoes")
      .select("endpoint")
      .eq("barbearia_id", data.barbearia_id);

    let enviados = 0;
    for (const i of inscricoes ?? []) {
      try {
        const jwt = await tokenVapid(i.endpoint);
        const r = await fetch(i.endpoint, {
          method: "POST",
          headers: {
            TTL: "120",
            Authorization: `vapid t=${jwt}, k=${publica}`,
            "Content-Length": "0",
          },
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
  });
