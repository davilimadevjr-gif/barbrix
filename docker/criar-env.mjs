// Cria o .env da VPS com as senhas e chaves já geradas. Uso: node docker/criar-env.mjs https://app.seudominio.com.br
import { createHmac, randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const url = process.argv[2]?.replace(/\/$/, "");
if (!url || !/^https?:\/\/[a-z0-9.-]+(:\d+)?$/.test(url)) { console.error("Informe o endereço do site, ex.: https://app.seudominio.com.br"); process.exit(1); }

const segredo = () => randomBytes(32).toString("hex");
const jwtSecret = segredo();
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const chave = (role) => {
  const agora = Math.floor(Date.now() / 1000);
  const t = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ role, iss: "supabase", iat: agora, exp: agora + 10 * 365 * 86400 })}`;
  return `${t}.${createHmac("sha256", jwtSecret).update(t).digest("base64url")}`;
};
const publica = chave("anon");
const valores = {
  DOMINIO: new URL(url).hostname, VITE_APP_URL: url, VITE_SUPABASE_URL: url, SUPABASE_URL: url,
  VITE_SUPABASE_PUBLISHABLE_KEY: publica, SUPABASE_PUBLISHABLE_KEY: publica, SUPABASE_SERVICE_ROLE_KEY: chave("service_role"),
  POSTGRES_PASSWORD: segredo(), JWT_SECRET: jwtSecret, WHATSAPP_WORKER_SECRET: segredo(), AGENDA_TOKEN_SECRET: segredo(),
};
let env = readFileSync(".env.example", "utf8");
for (const [k, v] of Object.entries(valores)) {
  if (!new RegExp(`^${k}=$`, "m").test(env)) throw new Error(`${k} não está vazio no .env.example`);
  env = env.replace(new RegExp(`^${k}=$`, "m"), `${k}=${v}`);
}
// "wx": nunca sobrescreve; trocar as chaves com o banco já criado derruba tudo
try { writeFileSync(".env", env, { flag: "wx", mode: 0o600 }); }
catch (e) { console.error(e.code === "EEXIST" ? "O .env já existe; não mexi nele." : e.message); process.exit(1); }
console.log("Criei o .env. Agora preencha o que falta: OPENAI_API_KEY, SMTP_*, GOOGLE_* e os segredos do Lovable.");
