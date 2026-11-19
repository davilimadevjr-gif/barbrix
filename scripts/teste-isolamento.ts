/**
 * Prova de isolamento multi-tenant: um dono (B) tenta ler e escrever dados de outra
 * barbearia (A). Uso: SESSAO_B=<arquivo de sessão json> BARBEARIA_A=<uuid> bun scripts/teste-isolamento.ts
 */
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const url = process.env["VITE_SUPABASE_URL"]!;
const key = process.env["VITE_SUPABASE_PUBLISHABLE_KEY"]!;
const sessao = JSON.parse(readFileSync(process.env["SESSAO_B"]!, "utf8")).session;
const A = process.env["BARBEARIA_A"]!;

const b = createClient(url, key, { auth: { persistSession: false } });
await b.auth.setSession({ access_token: sessao.access_token, refresh_token: sessao.refresh_token });
const anon = createClient(url, key, { auth: { persistSession: false } });

let falhas = 0;
const conferir = (nome: string, passou: boolean, extra = "") => {
  if (!passou) falhas++;
  console.log(`${passou ? "OK   " : "FALHA"} ${nome}${extra ? " — " + extra : ""}`);
};

// B cria a própria barbearia
const uid = sessao.user.id as string;
const { data: minha, error: e0 } = await b
  .from("barbearias")
  .insert({ owner_id: uid, nome: "Barbearia B Teste", slug: `teste-b-${uid.slice(0, 8)}` })
  .select("id")
  .single();
conferir("B cria a própria barbearia", !e0 && !!minha, e0?.message);

for (const t of ["barbearias", "barbeiros", "servicos", "produtos", "clientes", "agendamentos", "horarios", "bloqueios", "push_inscricoes"] as const) {
  const col = t === "barbearias" ? "id" : "barbearia_id";
  const { data } = await b.from(t).select("*").eq(col, A);
  conferir(`B não lê ${t} de A`, (data ?? []).length === 0, `${(data ?? []).length} linhas`);
  const { data: an } = await anon.from(t).select("*").eq(col, A);
  conferir(`Visitante não lê ${t} de A`, (an ?? []).length === 0, `${(an ?? []).length} linhas`);
}

const { error: e1 } = await b.from("barbeiros").insert({ barbearia_id: A, nome: "Intruso" });
conferir("B não cria barbeiro em A", !!e1);
const { data: up } = await b.from("barbearias").update({ nome: "Invadida" }).eq("id", A).select();
conferir("B não altera a barbearia A", (up ?? []).length === 0);
const { data: del } = await b.from("servicos").delete().eq("barbearia_id", A).select();
conferir("B não apaga serviços de A", (del ?? []).length === 0);
const { error: e2 } = await b.from("agendamentos").insert({ barbearia_id: A, cliente: "x", data_hora: "2030-01-01T10:00" });
conferir("B não cria agendamento direto em A", !!e2);
const { error: e3 } = await anon.from("agendamentos").insert({ barbearia_id: A, cliente: "x", data_hora: "2030-01-01T10:00" });
conferir("Visitante não cria agendamento direto (só pelo servidor)", !!e3);
const { error: e4 } = await b.from("user_roles").insert({ user_id: uid, role: "admin" });
conferir("B não se promove a admin", !!e4);
const { data: donoA } = await b.from("barbearias").select("owner_id").eq("id", A);
const pastaA = (donoA?.[0]?.owner_id as string | undefined) ?? "outro-dono";
const { error: e5 } = await b.storage.from("midia").upload(`${pastaA}/logos/intruso.txt`, new Blob(["x"]));
conferir("B não envia arquivo na pasta de A", !!e5);
const { error: e6 } = await anon.rpc("agendar_publico" as never, {} as never);
conferir("Visitante não chama a regra interna de agendamento", !!e6);
const { data: cat } = await anon.rpc("catalogo_publico", { _slug: "navalha-davi" });
const txt = JSON.stringify(cat ?? {});
conferir("Catálogo público não expõe dono nem comissão real", !txt.includes("owner_id") && !/"comissao_barbeiro":[1-9]/.test(txt));

if (minha) await b.from("barbearias").delete().eq("id", minha.id);
console.log(falhas === 0 ? "\nTODOS OS TESTES PASSARAM" : `\n${falhas} FALHA(S)`);
process.exit(falhas ? 1 : 0);
