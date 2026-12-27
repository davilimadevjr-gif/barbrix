// Cria (ou atualiza) o usuário adm da plataforma. Uso, na VPS:
//   docker compose exec site node criar-adm.mjs [email]
import { createInterface } from "node:readline";

const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: chave } = process.env;
const api = async (caminho, metodo = "GET", corpo, extra = {}) => {
  const r = await fetch(url + caminho, { method: metodo, headers: { apikey: chave, authorization: `Bearer ${chave}`, "content-type": "application/json", ...extra }, body: corpo && JSON.stringify(corpo) });
  const t = await r.text();
  if (!r.ok) throw new Error(`${r.status} ${t.slice(0, 200)}`);
  return t ? JSON.parse(t) : null;
};
const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
let oculto = false;
const escrever = rl._writeToOutput.bind(rl);
rl._writeToOutput = (t) => { if (!oculto) escrever(t); }; // a senha não aparece na tela
const perguntar = (q) => new Promise((ok) => rl.question(q, ok));
const perguntarSenha = async (q) => { process.stdout.write(q); oculto = true; const s = await perguntar(""); oculto = false; process.stdout.write("\n"); return s; };

try {
  const email = (process.argv[2] ?? (await perguntar("E-mail do adm: "))).trim().toLowerCase();
  console.log(`Adm: ${email}`);
  const senha = await perguntarSenha("Senha (não aparece; mínimo 8): ");
  if (!/^\S+@\S+\.\S+$/.test(email) || senha.length < 8) throw new Error("E-mail inválido ou senha curta.");
  if (senha !== await perguntarSenha("Repita a senha: ")) throw new Error("As senhas não são iguais.");
  const [perfil] = await api(`/rest/v1/profiles?select=id&email=eq.${encodeURIComponent(email)}`);
  const id = perfil?.id ?? (await api("/auth/v1/admin/users", "POST", { email, password: senha, email_confirm: true })).id;
  if (perfil) await api(`/auth/v1/admin/users/${id}`, "PUT", { password: senha, email_confirm: true });
  await api("/rest/v1/user_roles?on_conflict=user_id,role", "POST", { user_id: id, role: "admin" }, { prefer: "resolution=ignore-duplicates" });
  console.log(`Pronto. Entre em ${process.env.VITE_APP_URL ?? url}/auth com esse e-mail e senha.`);
} catch (e) { console.error("Não deu certo:", e.message); process.exitCode = 1; }
rl.close();
