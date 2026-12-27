// Importa a cópia tirada do Lovable (publico.json e auth-storage.json) para o banco novo e vazio.
// Cria os usuários e envia as imagens pela API; as tabelas saem como SQL na saída padrão, para o psql.
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";

const dir = process.argv[2];
const AUTH = process.env.AUTH_INTERNO ?? "http://auth:9999", STORAGE = process.env.STORAGE_INTERNO ?? "http://storage:5000";
const site = process.env.VITE_SUPABASE_URL, chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!dir || !site || !chave) throw new Error("Faltam a pasta dos dados ou variáveis do .env");
const cab = { authorization: `Bearer ${chave}`, apikey: chave };
const { usuarios } = JSON.parse(readFileSync(`${dir}/auth-storage.json`, "utf8"));
let texto = readFileSync(`${dir}/publico.json`, "utf8");

for (const u of usuarios) {
  const r = await fetch(`${AUTH}/admin/users`, {
    method: "POST", headers: { ...cab, "content-type": "application/json" },
    body: JSON.stringify({
      id: u.id, email: u.email, email_confirm: !!u.email_confirmed_at, user_metadata: u.raw_user_meta_data ?? {}, app_metadata: u.raw_app_meta_data ?? {},
      ...(u.encrypted_password ? { password_hash: u.encrypted_password } : {}),
    }),
  });
  // rodar de novo é seguro: aceita se o mesmo id já existe
  if (!r.ok && !(await fetch(`${AUTH}/admin/users/${u.id}`, { headers: cab })).ok) throw new Error(`usuário ${u.id}: ${r.status} ${await r.text()}`);
}
console.error(`${usuarios.length} usuários`);

// Cada imagem em uso aparece como link assinado do Lovable: baixa, envia e troca pelo link novo (10 anos, como em upload.ts)
const links = new Set(texto.match(/https:\/\/[a-z0-9]+\.supabase\.co\/storage\/v1\/object\/sign\/[^"\\\s]+/g) ?? []);
for (const link of links) {
  const caminho = new URL(link).pathname.replace("/storage/v1/object/sign/", "");
  const img = await fetch(link);
  if (!img.ok) throw new Error(`baixar ${caminho}: ${img.status}`);
  const up = await fetch(`${STORAGE}/object/${caminho}`, {
    method: "POST", body: await img.arrayBuffer(),
    headers: { ...cab, "content-type": img.headers.get("content-type") ?? "image/jpeg", "cache-control": "max-age=31536000", "x-upsert": "true" },
  });
  if (!up.ok) throw new Error(`enviar ${caminho}: ${up.status} ${await up.text()}`);
  const as = await fetch(`${STORAGE}/object/sign/${caminho}`, { method: "POST", headers: { ...cab, "content-type": "application/json" }, body: JSON.stringify({ expiresIn: 10 * 365 * 86400 }) });
  if (!as.ok) throw new Error(`assinar ${caminho}: ${as.status}`);
  texto = texto.replaceAll(link, `${site}/storage/v1${(await as.json()).signedURL}`);
}
console.error(`${links.size} imagens`);

const tabelas = Object.entries(JSON.parse(texto)).filter(([, l]) => l?.length);
const nome = (n) => { if (!/^[a-z_][a-z0-9_]*$/.test(n)) throw new Error(`nome inválido: ${n}`); return `"${n}"`; };
const tag = `$j${randomBytes(8).toString("hex")}$`;
const sql = [
  "DO $$ BEGIN IF EXISTS (SELECT 1 FROM public.barbearias WHERE owner_id IS NOT NULL) THEN RAISE EXCEPTION 'O banco já tem estabelecimentos com dono; importação cancelada.'; END IF; END $$;",
  "DELETE FROM public.barbearias; -- só as de demonstração, criadas pela primeira migration",
  "SET LOCAL session_replication_role = replica; -- copia como está, sem disparar regras nem depender da ordem",
];
for (const [t, linhas] of tabelas) {
  const cols = [...new Set(linhas.flatMap(Object.keys))].map(nome).join(", ");
  sql.push(`DELETE FROM public.${nome(t)};`,
    `INSERT INTO public.${nome(t)} (${cols}) SELECT ${cols} FROM jsonb_populate_recordset(NULL::public.${nome(t)}, ${tag}${JSON.stringify(linhas)}${tag}::jsonb);`);
}
sql.push(
  "SELECT setval(pg_get_serial_sequence('public.pedidos', 'numero'), coalesce(max(numero), 1), max(numero) IS NOT NULL) FROM public.pedidos;",
  "SELECT setval('public.clube_vendas_numero', coalesce(max(numero), 1), max(numero) IS NOT NULL) FROM public.clube_vendas;",
  "UPDATE public.whatsapp_config SET verificado_em = NULL;", // conexões da Meta não valem aqui: cada loja lê o QR Code
  "SELECT 'importado: ' || count(*) || ' estabelecimentos' FROM public.barbearias;");
console.error(`${tabelas.length} tabelas, ${tabelas.reduce((n, [, l]) => n + l.length, 0)} linhas`);
console.log(sql.join("\n")); // só no fim: se algo falhou antes, o psql não recebe nada
