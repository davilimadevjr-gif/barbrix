/**
 * Testes de aceite do motor de agenda (Etapa A). Cria uma barbearia temporária,
 * roda os 6 critérios direto nas funções do banco e apaga tudo no final.
 * Uso: bun scripts/teste-motor-agenda.ts  (precisa de SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, AGENDA_TOKEN_SECRET)
 */
import { createClient } from "@supabase/supabase-js";

const url = process.env["SUPABASE_URL"]!;
const key = process.env["SUPABASE_SERVICE_ROLE_KEY"]!;
const segredo = process.env["AGENDA_TOKEN_SECRET"]!;
const db = createClient(url, key, {
  auth: { persistSession: false },
  global: {
    fetch: (i, init) => {
      const h = new Headers(init?.headers);
      if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization");
      h.set("apikey", key);
      return fetch(i, { ...init, headers: h });
    },
  },
});

let falhas = 0;
const ok = (nome: string, passou: boolean, extra = "") => {
  if (!passou) falhas++;
  console.log(`${passou ? "OK   " : "FALHA"} ${nome}${extra ? " — " + extra : ""}`);
};
const must = <T>(r: { data: T; error: unknown }) => {
  if (r.error) throw new Error(JSON.stringify(r.error));
  return r.data;
};

// data alvo: daqui a 3 dias, no calendário de Fortaleza
const hojeFortaleza = new Date(Date.now() - 3 * 3600_000);
const alvo = new Date(Date.UTC(hojeFortaleza.getUTCFullYear(), hojeFortaleza.getUTCMonth(), hojeFortaleza.getUTCDate() + 3));
const data = alvo.toISOString().slice(0, 10);
const dow = alvo.getUTCDay();
const slug = `teste-motor-${Date.now()}`;

const b = must(await db.from("barbearias").insert({ nome: "Teste Motor", slug, fuso: "America/Fortaleza" }).select("id").single()) as { id: string };
must(await db.from("assinaturas").upsert({ barbearia_id: b.id, plano: "trial", status: "trialing", trial_ends_at: new Date(Date.now() + 7 * 864e5).toISOString() }, { onConflict: "barbearia_id" }));
const B = b.id;
try {
  const [X, Y] = must(await db.from("barbeiros").insert([{ barbearia_id: B, nome: "X" }, { barbearia_id: B, nome: "Y" }]).select("id, nome").order("nome")) as { id: string }[];
  const s = must(await db.from("servicos").insert({ barbearia_id: B, nome: "Corte 60", duracao: 60, preco: 50 }).select("id").single()) as { id: string };
  must(await db.from("barbeiro_servicos").upsert([X, Y].map((x) => ({ barbearia_id: B, barbeiro_id: x.id, servico_id: s.id })), { onConflict: "barbeiro_id,servico_id", ignoreDuplicates: true }));
  // expediente com pausa de almoço: 09-12 e 14-15
  must(await db.from("barbeiro_horarios").insert([X, Y].flatMap((x) => [
    { barbearia_id: B, barbeiro_id: x.id, dia_semana: dow, inicio: "09:00", fim: "12:00" },
    { barbearia_id: B, barbeiro_id: x.id, dia_semana: dow, inicio: "14:00", fim: "15:00" },
  ])));

  const horarios = async (barbeiro: string | null) =>
    (must(await db.rpc("buscar_horarios_publico", { _slug: slug, _servico_id: s.id, _barbeiro_id: barbeiro, _data: data })) as { horario: string; inicio: string; barbeiros: string[] }[]);

  // 1. serviço de 60 min não oferece os 30 min finais do expediente
  let h = (await horarios(X.id)).map((x) => x.horario);
  ok("1. 60 min: oferece 11:00 e não oferece 11:30 (fim 12:00)", h.includes("11:00") && !h.includes("11:30"), h.join(" "));
  ok("1b. pausa de almoço respeitada (nada entre 12:00 e 14:00; 14:30 não cabe)", !h.some((x) => x >= "12:00" && x < "14:00") && h.includes("14:00") && !h.includes("14:30"));

  // 2. folga bloqueia horários
  must(await db.from("folgas").insert({ barbearia_id: B, barbeiro_id: X.id, inicio: `${data}T10:00:00-03:00`, fim: `${data}T10:30:00-03:00`, motivo: "teste" }));
  h = (await horarios(X.id)).map((x) => x.horario);
  ok("2. folga 10:00–10:30 bloqueia 09:30 e 10:00, mantém 09:00 e 10:30", !h.includes("09:30") && !h.includes("10:00") && h.includes("09:00") && h.includes("10:30"), h.join(" "));
  const hy = (await horarios(Y.id)).map((x) => x.horario);
  ok("2b. folga de X não afeta Y", hy.includes("10:00"));

  // 3. dois pedidos simultâneos pelo mesmo horário: só um passa
  const pedir = (barbeiro: string | null, hora: string, tel: string, ip: string) =>
    db.rpc("criar_agendamento", { _slug: slug, _barbeiro_id: barbeiro, _servico_id: s.id, _produto_id: null, _data_hora: `${data}T${hora}`,
      _cliente: "Cliente Teste", _whatsapp: tel, _chave_ip: ip, _segredo: segredo }).then((r) => must(r) as Record<string, unknown>);
  const [r1, r2] = await Promise.all([pedir(X.id, "11:00", "85999990001", "t1"), pedir(X.id, "11:00", "85999990002", "t2")]);
  const oks = [r1, r2].filter((r) => r["ok"]).length;
  const neg = [r1, r2].find((r) => !r["ok"]);
  ok("3. simultâneos no mesmo horário: exatamente 1 aceito", oks === 1, `aceitos=${oks}`);
  ok("3b. o outro recebe 'horario_indisponivel'", neg?.["codigo"] === "horario_indisponivel", String(neg?.["erro"]));
  const [c1, c2] = await Promise.all([pedir(X.id, "10:30", "85999990003", "t3"), pedir(X.id, "11:00", "85999990004", "t4")]);
  ok("3c. sobreposição parcial (10:30 de 60 min x 11:00 já ocupado) recusada", !c1["ok"] && !c2["ok"], `${c1["codigo"]} / ${c2["codigo"]}`);

  // 4. "qualquer barbeiro"
  const q1 = await pedir(X.id, "09:00", "85999990005", "t5");
  const q2 = await pedir(null, "09:00", "85999990006", "t6");
  ok("4. 'qualquer barbeiro' com X ocupado às 09:00 escolhe Y", q1["ok"] === true && q2["ok"] === true && q2["barbeiro_id"] === Y.id);
  const q3 = await pedir(null, "09:00", "85999990007", "t7");
  ok("4b. com X e Y ocupados, 'qualquer barbeiro' recusa", q3["codigo"] === "horario_indisponivel");

  // 5. cancelar dentro do prazo é recusado com mensagem clara
  const daquiUmaHora = new Date(Date.now() + 60 * 60_000);
  daquiUmaHora.setUTCSeconds(0, 0);
  const perto = must(await db.from("agendamentos").insert({ barbearia_id: B, cliente: "Perto", cliente_whatsapp: "85999990008", barbeiro_id: Y.id,
    servico_id: s.id, data_hora: "", inicio: daquiUmaHora.toISOString(), status: "pendente", encaixe: true }).select("id").single()) as { id: string };
  const tokPerto = must(await db.rpc("gerar_token_agendamento", { _id: perto.id, _segredo: segredo })) as string;
  const cp = must(await db.rpc("cancelar_agendamento", { _id: perto.id, _token: tokPerto, _telefone: null, _segredo: segredo })) as Record<string, unknown>;
  ok("5. cancelar a 1 h do horário (prazo 2 h) é recusado", cp["codigo"] === "fora_do_prazo", String(cp["erro"]));
  const tokQ1 = q1["token"] as string;
  const errado = must(await db.rpc("cancelar_agendamento", { _id: q1["id"], _token: tokPerto, _telefone: null, _segredo: segredo })) as Record<string, unknown>;
  ok("5b. token de outro agendamento não vale", errado["codigo"] === "identidade");
  const adult = tokQ1.slice(0, -1) + (tokQ1.endsWith("0") ? "1" : "0");
  const ad = must(await db.rpc("cancelar_agendamento", { _id: q1["id"], _token: adult, _telefone: null, _segredo: segredo })) as Record<string, unknown>;
  ok("5c. token adulterado não vale", ad["codigo"] === "identidade");
  const rm = must(await db.rpc("remarcar_agendamento", { _id: q1["id"], _token: tokQ1, _telefone: null, _data_hora: `${data}T14:00`, _segredo: segredo })) as Record<string, unknown>;
  ok("5d. remarcar com token válido fora do prazo funciona", rm["ok"] === true);
  const velho = must(await db.rpc("cancelar_agendamento", { _id: q1["id"], _token: tokQ1, _telefone: null, _segredo: segredo })) as Record<string, unknown>;
  ok("5e. token antigo perde validade após remarcar", velho["codigo"] === "identidade");
  const cf = must(await db.rpc("cancelar_agendamento", { _id: q1["id"], _token: rm["token"], _telefone: null, _segredo: segredo })) as Record<string, unknown>;
  ok("5f. cancelar com o novo token, fora do prazo, funciona", cf["ok"] === true);
  const ct = must(await db.rpc("cancelar_agendamento", { _id: q2["id"], _token: null, _telefone: "(85) 99999-0006", _segredo: segredo })) as Record<string, unknown>;
  ok("5g. cancelar pelo telefone do cliente funciona", ct["ok"] === true);

  // 6. horários corretos no fuso da barbearia
  const fz = (await horarios(Y.id)).find((x) => x.horario === "10:00");
  ok("6. Fortaleza: 10:00 local = 13:00 UTC", !!fz && new Date(fz.inicio).toISOString().endsWith("T13:00:00.000Z"), fz?.inicio);
  must(await db.from("barbearias").update({ fuso: "America/Manaus" }).eq("id", B));
  const mn = (await horarios(Y.id)).find((x) => x.horario === "10:00");
  ok("6b. Manaus: 10:00 local = 14:00 UTC", !!mn && new Date(mn.inicio).toISOString().endsWith("T14:00:00.000Z"), mn?.inicio);
  const ag = must(await db.from("agendamentos").select("data_hora, inicio").eq("id", r1["ok"] ? r1["id"] : r2["id"]).single()) as { data_hora: string };
  ok("6c. texto antigo (data_hora) continua em hora local", ag.data_hora === `${data}T11:00`, ag.data_hora);

  // limites preservados
  const lim = await Promise.all([1, 2, 3, 4, 5, 6].map(() => pedir(X.id, "14:00", "85999990099", "mesmo-ip")));
  ok("Extra: limite de 5 tentativas/hora por IP preservado", lim.some((r) => r["codigo"] === "limite"));
} finally {
  await db.from("tentativas_agendamento").delete().eq("barbearia_id", B);
  await db.from("agendamentos").delete().eq("barbearia_id", B);
  await db.from("clientes").delete().eq("barbearia_id", B);
  await db.from("barbearias").delete().eq("id", B);
}
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTodos os testes passaram.");
process.exit(falhas ? 1 : 0);
