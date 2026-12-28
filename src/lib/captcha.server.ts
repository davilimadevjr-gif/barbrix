/** Confere o captcha invisível no Cloudflare; sem chave configurada, libera. */
export async function captchaValido(token: string, ip: string) {
  const segredo = process.env["TURNSTILE_SECRET_KEY"];
  if (!segredo) return true; // captcha ainda não configurado
  if (!token) return false;
  const corpo = new FormData();
  corpo.set("secret", segredo);
  corpo.set("response", token);
  if (ip) corpo.set("remoteip", ip);
  const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body: corpo,
  });
  const j = (await r.json()) as { success?: boolean };
  return j.success === true;
}
