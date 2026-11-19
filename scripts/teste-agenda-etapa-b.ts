/**
 * Testes da Etapa B do motor de agenda: segurança das funções, isolamento entre barbearias,
 * antecedência, vínculos automáticos e serviço sem barbeiro.
 * Uso: bun scripts/teste-agenda-etapa-b.ts  (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, AGENDA_TOKEN_SECRET,
 * VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY). Cria usuários e barbearias temporários e apaga tudo no final.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env["SUPABASE_URL"]!;
const key = process.env["SUPABASE_SERVICE_ROLE_KEY"]!;
const pubUrl = process.env["VITE_SUPABASE_URL"]!;
const pub = process.env["VITE_SUPABASE_PUBLISHABLE_KEY"]!;
const segredo = process.env["AGENDA_TOKEN_SECRET"]!;
const shim = (k: string) => ({
  fetch: (i: RequestInfo | URL, init?: RequestInit) => {
    const h = new Headers(init?.headers);
    if (k.startsWith("sb_") && h.get("Authorization") === `Bearer ${k}`) h.delete("Authorization");
    h.set("apikey", k);
    return fetch(i, { ...init, headers: h });
  },
});
const admin = createClient(url, key, { auth: { persistSession: false }, global: shim(key) });
const anon = createClient(pubUrl, pub, { auth: { persistSession: false } });

let falhas = 0;
const ok = (nome: string, passou: boolean, extra = "") => {
  if (!passou) falhas++;
  console.log(`${passou ? "OK   " : "FALHA"} ${nome}${extra ? " — " + extra : ""}`);
};
const must = <T>(r: { data: T; error: unknown }) => {
  if (r.error) throw new Error(JSON.stringify(r.error));
  return r.data;
};

const hojeF = new Date(Date.now() - 3 * 3600_000);
const alvo = new Date(Date.UTC(hojeF.getUTCFullYear(), hojeF.getUTCMonth(), hojeF.getUTCDate() + 3));
const data = alvo.toISOString().slice(0, 10);
const dow = alvo.getUTCDay();
const stamp = Date.now();
const usuarios: string[] = [];
const barbearias: string[] = [];

async function dono(n: string) {
  const email = `teste-agenda-${n}-${stamp}@example.com`;
  const senha = `Senha-${stamp}-${n}!`;
  const u = must(await admin.auth.admin.createUser({ email, password: senha, email_confirm: true })) as { user: { id: string } };
  usuarios.push(u.user.id);
  const c = createClient(pubUrl, pub, { auth: { persistSession: false } });
  must(await c.auth.signInWithPassword({ email, password: senha }));
  const b = must(await c.from("barbearias").insert({ owner_id: u.user.id, nome: `Teste ${n}`, slug: `teste-ag-${n}-${stamp}` }).select("id, slug").single()) as { id: string; slug: string };
  barbearias.push(b.id);
  return { c, b };
}

try {
  const A = await dono("a");
  const B = await dono("b");
  // Barbearia A: expediente padrão + barbeiro + serviço (pelos caminhos normais do dono)
  must(await A.c.from("horarios").insert({ barbearia_id: A.b.id, dia_semana: dow, inicio: "09:00", fim: "12:00", intervalo: 30, ativo: true }));
  const x = must(await A.c.from("barbeiros").insert({ barbearia_id: A.b.id, nome: "Novo X" }).select("id").single()) as { id: string };
  const s = must(await A.c.from("servicos").insert({ barbearia_id: A.b.id, nome: "Corte", duracao: 30, preco: 40 }).select("id").single()) as { id: string };

  const busca = async (servico: string, barbeiro: string | null) =>
    (must(await anon.rpc("buscar_horarios_publico", { _slug: A.b.slug, _servico_id: servico, _barbeiro_id: barbeiro as string, _data: data })) as { horario: string }[]).map((h) => h.horario);

  // 7b. serviço e barbeiro novos já aparecem com horários
  const hx = await busca(s.id, x.id);
  ok("7b. barbeiro novo recebeu o expediente padrão e o serviço novo já tem horários", hx.length === 6 && hx[0] === "09:00", hx.join(" "));
  const y = must(await A.c.from("barbeiros").insert({ barbearia_id: A.b.id, nome: "Novo Y" }).select("id").single()) as { id: string };
  const hy = await busca(s.id, y.id);
  ok("7b'. segundo barbeiro novo já aparece com horários no serviço existente", hy.length === 6);

  // 7a. antecedência mínima e máxima
  must(await A.c.from("barbearias").update({ antecedencia_min: 5 * 24 * 60 }).eq("id", A.b.id));
  ok("7a. antecedência mínima de 5 dias esconde o dia +3", (await busca(s.id, null)).length === 0);
  must(await A.c.from("barbearias").update({ antecedencia_min: 30, antecedencia_max_dias: 2 }).eq("id", A.b.id));
  ok("7a'. antecedência máxima de 2 dias esconde o dia +3", (await busca(s.id, null)).length === 0);
  must(await A.c.from("barbearias").update({ antecedencia_max_dias: 5 }).eq("id", A.b.id));
  ok("7a''. antecedência máxima de 5 dias mostra o dia +3", (await busca(s.id, null)).length > 0);

  // 7c. serviço sem barbeiro: sem erro, lista vazia, catálogo sem vínculo
  const s2 = must(await A.c.from("servicos").insert({ barbearia_id: A.b.id, nome: "Sem ninguém", duracao: 30, preco: 10 }).select("id").single()) as { id: string };
  must(await A.c.from("barbeiro_servicos").delete().eq("servico_id", s2.id));
  const r2 = await anon.rpc("buscar_horarios_publico", { _slug: A.b.slug, _servico_id: s2.id, _barbeiro_id: null as unknown as string, _data: data });
  const cat = must(await anon.rpc("catalogo_publico", { _slug: A.b.slug })) as { barbeiro_servicos: { servico_id: string }[] };
  ok("7c. serviço sem barbeiro: busca não quebra e volta vazia", !r2.error && (r2.data ?? []).length === 0);
  ok("7c'. catálogo informa que o serviço não tem barbeiro", !cat.barbeiro_servicos.some((v) => v.servico_id === s2.id));

  // Um agendamento real de A para os testes seguintes
  const agA = must(await admin.rpc("criar_agendamento", { _slug: A.b.slug, _barbeiro_id: x.id, _servico_id: s.id, _produto_id: null as unknown as string,
    _data_hora: `${data}T10:00`, _cliente: "Cliente A", _whatsapp: "85988887777", _chave_ip: "seg", _segredo: segredo })) as { ok: boolean; id: string; token: string };
  ok("Preparação: agendamento criado em A", agA.ok === true);

  // 6a. funções internas e de token: nem anônimo nem logado executam
  const proibidas: [string, Record<string, unknown>][] = [
    ["_horarios_livres", { _barbearia_id: A.b.id, _servico_id: s.id, _barbeiro_id: null, _data: data }],
    ["_verificar_token", { _token: agA.token, _segredo: "x".repeat(40) }],
    ["gerar_token_agendamento", { _id: agA.id, _segredo: "x".repeat(40) }],
    ["_criar_agendamento", { _barbearia_id: A.b.id, _barbeiro_id: x.id, _servico_id: s.id, _produto_id: null, _data_hora: `${data}T11:00`, _cliente: "Z", _whatsapp: "", _encaixe: true, _status: "confirmado" }],
    ["_remarcar_agendamento", { _id: agA.id, _data_hora: `${data}T11:00`, _encaixe: true }],
    ["_cliente_pode_alterar", { _id: agA.id, _token: agA.token, _telefone: null, _segredo: "x".repeat(40) }],
    ["criar_agendamento", { _slug: A.b.slug, _barbeiro_id: x.id, _servico_id: s.id, _produto_id: null, _data_hora: `${data}T11:00`, _cliente: "Z", _whatsapp: "85911112222", _chave_ip: "x", _segredo: "x".repeat(40) }],
    ["cancelar_agendamento", { _id: agA.id, _token: agA.token, _telefone: null, _segredo: "x".repeat(40) }],
    ["remarcar_agendamento", { _id: agA.id, _token: agA.token, _telefone: null, _data_hora: `${data}T11:00`, _segredo: "x".repeat(40) }],
    ["detalhes_agendamento", { _token: agA.token, _segredo: "x".repeat(40) }],
    ["agendar_publico", { _slug: A.b.slug, _barbeiro_id: x.id, _servico_id: s.id, _produto_id: null, _data_hora: `${data}T11:00`, _cliente: "Z", _whatsapp: "85911112222", _chave_ip: "x" }],
  ];
  for (const [quem, cli] of [["anônimo", anon], ["dono logado", A.c]] as [string, SupabaseClient][]) {
    for (const [fn, args] of proibidas) {
      const r = await cli.rpc(fn, args);
      ok(`6a. ${quem} não executa ${fn}`, !!r.error && r.data == null, r.error?.code ?? "executou!");
    }
  }
  const dir = await A.c.from("agendamentos").insert({ barbearia_id: A.b.id, cliente: "Direto", data_hora: `${data}T11:30`, servico_id: s.id, barbeiro_id: x.id });
  ok("6a'. dono não grava direto na tabela de agendamentos", !!dir.error, dir.error?.code);
  const upd = await A.c.from("agendamentos").update({ status: "cancelado" }).eq("id", agA.id).select("id");
  ok("6a''. dono não altera direto a tabela de agendamentos", !!upd.error || (upd.data ?? []).length === 0, upd.error?.code);

  // 6b. dono de B não usa as funções do painel em A
  const pc = must(await B.c.rpc("painel_criar_agendamento", { _barbearia_id: A.b.id, _barbeiro_id: x.id, _servico_id: s.id, _produto_id: null as unknown as string, _data_hora: `${data}T11:00`, _cliente: "Intruso", _whatsapp: "", _encaixe: true, _status: "confirmado" })) as { codigo: string };
  ok("6b. B não cria agendamento em A", pc.codigo === "sem_acesso");
  const pr = must(await B.c.rpc("painel_remarcar_agendamento", { _id: agA.id, _data_hora: `${data}T11:00`, _encaixe: true })) as { codigo: string };
  ok("6b. B não remarca agendamento de A", pr.codigo === "sem_acesso");
  const pca = must(await B.c.rpc("painel_cancelar_agendamento", { _id: agA.id })) as { codigo: string };
  ok("6b. B não cancela agendamento de A", pca.codigo === "sem_acesso");
  const ps = must(await B.c.rpc("painel_atualizar_status", { _id: agA.id, _status: "concluido" })) as { codigo: string };
  ok("6b. B não muda status de agendamento de A", ps.codigo === "sem_acesso");
  const pl = must(await B.c.rpc("painel_marcar_lidos", { _ids: [agA.id] })) as number;
  ok("6b. B não marca como lido agendamento de A", pl === 0);
  const pg = await B.c.rpc("painel_grade_dia", { _barbearia_id: A.b.id, _data: data, _barbeiro_id: null as unknown as string });
  ok("6b. B não vê a grade de A", !!pg.error);
  const pb = await B.c.rpc("buscar_horarios", { _barbearia_id: A.b.id, _servico_id: s.id, _barbeiro_id: null as unknown as string, _data: data });
  ok("6b. B não usa a busca do painel de A", !!pb.error);
  for (const t of ["barbeiro_horarios", "folgas", "barbeiro_servicos"] as const) {
    const r = await B.c.from(t).select("*").eq("barbearia_id", A.b.id);
    ok(`6b. B não lê ${t} de A`, (r.data ?? []).length === 0);
  }
  const ib = await B.c.from("barbeiro_horarios").insert({ barbearia_id: A.b.id, barbeiro_id: x.id, dia_semana: 1, inicio: "08:00", fim: "09:00" });
  ok("6b. B não cria expediente em A", !!ib.error);
  const fb = await B.c.from("folgas").insert({ barbearia_id: B.b.id, barbeiro_id: x.id, inicio: `${data}T08:00:00Z`, fim: `${data}T09:00:00Z` });
  ok("6b. B não cria folga na sua barbearia para barbeiro de A", !!fb.error);
  const agStill = must(await admin.from("agendamentos").select("status, cliente").eq("id", agA.id).single()) as { status: string };
  ok("6b. agendamento de A segue intacto", agStill.status === "pendente");
  // O próprio dono de A consegue
  const own = must(await A.c.rpc("painel_atualizar_status", { _id: agA.id, _status: "confirmado" })) as { ok: boolean };
  ok("6b'. dono de A muda o status do próprio agendamento", own.ok === true);
  const enc = must(await A.c.rpc("painel_criar_agendamento", { _barbearia_id: A.b.id, _barbeiro_id: x.id, _servico_id: s.id, _produto_id: null as unknown as string, _data_hora: `${data}T10:15`, _cliente: "Encaixe sobreposto", _whatsapp: "", _encaixe: true, _status: "confirmado" })) as { codigo: string };
  ok("6b'. encaixe do dono continua barrado se sobrepõe outro horário", enc.codigo === "horario_indisponivel");
  const enc2 = must(await A.c.rpc("painel_criar_agendamento", { _barbearia_id: A.b.id, _barbeiro_id: x.id, _servico_id: s.id, _produto_id: null as unknown as string, _data_hora: `${data}T12:40`, _cliente: "Encaixe fora", _whatsapp: "", _encaixe: true, _status: "confirmado" })) as { ok: boolean };
  ok("6b'. dono encaixa fora da grade quando não sobrepõe", enc2.ok === true);

  // 6c. o segredo nunca aparece em resposta/erro nem em log do código
  const respostas = [
    await admin.rpc("detalhes_agendamento", { _token: "lixo", _segredo: segredo }),
    await admin.rpc("cancelar_agendamento", { _id: agA.id, _token: "lixo", _telefone: null as unknown as string, _segredo: segredo }),
    await admin.rpc("remarcar_agendamento", { _id: agA.id, _token: "a.b.c", _telefone: null as unknown as string, _data_hora: "errado", _segredo: segredo }),
    await admin.rpc("gerar_token_agendamento", { _id: "00000000-0000-0000-0000-000000000000", _segredo: "curto" }),
    await admin.rpc("criar_agendamento", { _slug: "nao-existe", _barbeiro_id: null as unknown as string, _servico_id: s.id, _produto_id: null as unknown as string, _data_hora: "x", _cliente: "", _whatsapp: "", _chave_ip: "z", _segredo: segredo }),
  ];
  ok("6c. nenhuma resposta ou erro das funções contém o segredo", respostas.every((r) => !JSON.stringify(r).includes(segredo)));
  const det = must(await admin.rpc("detalhes_agendamento", { _token: agA.token, _segredo: segredo })) as Record<string, unknown>;
  ok("6c'. detalhes pelo link funcionam e não devolvem o segredo", det["ok"] === true && !JSON.stringify(det).includes(segredo));
  const arquivos: string[] = [];
  const andar = (d: string) => readdirSync(d).forEach((f) => { const p = join(d, f); statSync(p).isDirectory() ? andar(p) : /\.(ts|tsx)$/.test(p) && arquivos.push(p); });
  andar("src");
  const vaza = arquivos.filter((f) => /console\.\w+\([^)]*(segredo|AGENDA_TOKEN_SECRET)/i.test(readFileSync(f, "utf8")));
  const front = arquivos.filter((f) => !f.endsWith(".functions.ts") && readFileSync(f, "utf8").includes("AGENDA_TOKEN_SECRET"));
  ok("6c''. o código não loga o segredo", vaza.length === 0, vaza.join(", "));
  ok("6c'''. o segredo só é lido em funções de servidor", front.length === 0, front.join(", "));
} finally {
  for (const id of barbearias) {
    for (const t of ["tentativas_agendamento", "agendamentos", "clientes", "folgas", "barbeiro_horarios", "barbeiro_servicos", "horarios", "servicos", "barbeiros"] as const)
      await admin.from(t).delete().eq("barbearia_id", id);
    await admin.from("barbearias").delete().eq("id", id);
  }
  for (const u of usuarios) await admin.auth.admin.deleteUser(u);
}
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTodos os testes passaram.");
process.exit(falhas ? 1 : 0);
