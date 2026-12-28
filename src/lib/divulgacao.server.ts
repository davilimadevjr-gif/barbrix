// Envio dos disparos e dos avisos da lista de espera, chamado pelo agendador do WhatsApp.
import type { Canal } from "./automacoes.server";

export type Banco = {
  rpc: (fn: string, args?: object) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
  from: (tabela: string) => { update: (v: object) => { eq: (c: string, v: unknown) => PromiseLike<unknown> } };
};

async function padrao(): Promise<{ db: Banco; canal: Canal }> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { canalWhatsApp } = await import("./automacoes.server");
  return { db: supabaseAdmin as unknown as Banco, canal: canalWhatsApp };
}

interface Envio { id: number; barbearia_id: string; barbearia: string; nome: string; telefone: string; texto: string }

/** O banco já marcou cada linha como "enviando": se algo cair no meio, ela não é reenviada. */
export async function processarCampanhas(dep?: { db: Banco; canal: Canal }) {
  const { db, canal } = dep ?? (await padrao());
  const { data, error } = await db.rpc("campanha_reservar", { _por_loja: 10 });
  if (error) throw new Error(error.message);
  let enviados = 0;
  for (const e of (data ?? []) as Envio[]) {
    const r = await canal.enviar(e.barbearia_id, e.telefone, { nome: e.nome, barbearia: e.barbearia, texto: e.texto })
      .catch(() => ({ ok: false }));
    await db.from("campanha_envios").update({ status: r.ok ? "enviado" : "falhou" }).eq("id", e.id);
    if (r.ok) enviados++;
  }
  return enviados;
}

interface Espera { id: string; barbearia_id: string; slug: string; barbearia: string; cliente: string; telefone: string; data: string }

export async function processarListaEspera(dep?: { db: Banco; canal: Canal }, urlApp = process.env["APP_URL"] ?? process.env["VITE_APP_URL"] ?? "") {
  const { db, canal } = dep ?? (await padrao());
  const { data, error } = await db.rpc("espera_reservar", { _limite: 20 });
  if (error) throw new Error(error.message);
  let enviados = 0;
  for (const e of (data ?? []) as Espera[]) {
    const dia = `${e.data.slice(8, 10)}/${e.data.slice(5, 7)}`;
    const texto = `Abriu um horário no dia ${dia}. Quem marcar primeiro fica com a vaga${urlApp ? `: ${urlApp}/b/${e.slug}` : "."}`;
    const r = await canal.enviar(e.barbearia_id, e.telefone, { nome: e.cliente, barbearia: e.barbearia, texto }).catch(() => ({ ok: false }));
    // Se não saiu, volta para a fila.
    if (r.ok) enviados++;
    else await db.from("lista_espera").update({ status: "aguardando", avisado_em: null }).eq("id", e.id);
  }
  return enviados;
}
