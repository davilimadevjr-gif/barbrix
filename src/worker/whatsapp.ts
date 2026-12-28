// Worker do WhatsApp: mantém as sessões, processa mensagens e roda o agendador.
// Uso: bun run worker. Rode UM processo só; a porta ocupada impede o segundo.
import { createHash, timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage } from "node:http";
import { aoConectarWA, aoDesconectarWA, atualizarEntrega, guardarMensagem, ouvirAudio, processarEvento, processarPendentes, respostaPeloCelular, rodarAgendador } from "@/lib/whatsapp.server";
import { criarSessoes } from "./sessoes";

const segredo = process.env["WHATSAPP_WORKER_SECRET"];
if (!segredo || segredo.length < 32) throw new Error("Defina WHATSAPP_WORKER_SECRET (32 caracteres ou mais).");
const porta = Number(process.env["WHATSAPP_WORKER_PORT"] ?? 3100);
const host = process.env["WHATSAPP_WORKER_HOST"] ?? "127.0.0.1"; // 0.0.0.0 só dentro do Docker

const sessoes = criarSessoes(process.env["WHATSAPP_SESSOES_DIR"] ?? ".whatsapp-sessoes", {
  async mensagem(id, m, baixarAudio) {
    if (baixarAudio) {
      const falado = await ouvirAudio(id, m, baixarAudio);
      if (falado) m = { ...m, text: { body: falado } };
    }
    let evento: string | null = null;
    // o WhatsApp não reenvia: insiste antes de desistir de gravar
    for (let t = 0; ; t++) {
      try { evento = await guardarMensagem(id, m); break; }
      catch (e) { if (t === 4) throw e; await new Promise((r) => setTimeout(r, 1000 * 2 ** t)); }
    }
    if (evento) await processarEvento(evento);
  },
  respostaPeloCelular: (id, m) => respostaPeloCelular(id, m.from, m.id, m.text?.body ?? `[${m.type}]`),
  entrega: atualizarEntrega,
  conectou: aoConectarWA,
  desconectou: aoDesconectarWA,
});

const hash = (s: string) => createHash("sha256").update(s).digest();
const esperado = hash(`Bearer ${segredo}`);
async function lerCorpo(req: IncomingMessage) {
  let t = "";
  for await (const p of req) { t += p; if (t.length > 20_000) throw new Error("corpo grande demais"); }
  return JSON.parse(t) as { para?: unknown; texto?: unknown };
}

const servidor = createServer((req, res) => {
  const responder = (st: number, corpo: unknown) => { res.writeHead(st, { "content-type": "application/json" }).end(JSON.stringify(corpo)); };
  void (async () => {
    if (!timingSafeEqual(hash(req.headers.authorization ?? ""), esperado)) return responder(401, { erro: "não autorizado" });
    const [, id, acao] = /^\/sessoes\/([0-9a-f-]{36})(?:\/(conectar|enviar))?$/.exec(req.url ?? "") ?? [];
    if (!id) return responder(404, { erro: "não encontrado" });
    if (req.method === "GET" && !acao) return responder(200, sessoes.estado(id));
    if (req.method === "DELETE" && !acao) { await sessoes.desconectar(id); return responder(200, sessoes.estado(id)); }
    if (req.method === "POST" && acao === "conectar") { await sessoes.conectar(id); return responder(200, sessoes.estado(id)); }
    if (req.method === "POST" && acao === "enviar") {
      const c = await lerCorpo(req);
      if (typeof c.para !== "string" || !/^\d{8,15}$/.test(c.para) || typeof c.texto !== "string" || !c.texto) return responder(200, { ok: false, erro: "Telefone ou texto inválido." });
      return responder(200, await sessoes.enviar(id, c.para, c.texto));
    }
    return responder(405, { erro: "método não aceito" });
  })().catch((e) => { console.error("worker", e); responder(500, { erro: "falha interna" }); });
});

/** Repete a tarefa sem sobrepor execuções. */
function aCada(ms: number, nome: string, tarefa: () => Promise<unknown>) {
  let rodando = false;
  setInterval(() => {
    if (rodando) return;
    rodando = true;
    tarefa().catch((e) => console.error(nome, e)).finally(() => { rodando = false; });
  }, ms);
}

servidor.on("error", (e) => { console.error("worker do WhatsApp não iniciou:", e.message); process.exit(1); });
servidor.listen(porta, host, () => {
  console.log(`worker do WhatsApp em ${host}:${porta}`);
  void sessoes.retomar().then((n) => console.log(`${n} sessão(ões) retomada(s)`));
  if (!process.env["SUPABASE_SERVICE_ROLE_KEY"]) { console.warn("Sem SUPABASE_SERVICE_ROLE_KEY: só conecta; não grava nem responde mensagens."); return; }
  aCada(60_000, "pendentes", () => processarPendentes());
  aCada(5 * 60_000, "agendador", rodarAgendador);
});

for (const sinal of ["SIGINT", "SIGTERM"] as const) process.on(sinal, () => { sessoes.fechar(); servidor.close(); process.exit(0); });
