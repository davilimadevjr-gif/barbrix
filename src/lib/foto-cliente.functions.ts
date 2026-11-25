import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const TIPOS: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const MAX = 5 * 1024 * 1024;
const BUCKET = "clientes-fotos";

function segredo() {
  const s = process.env["AGENDA_TOKEN_SECRET"];
  if (!s) throw new Error("Configuração do servidor incompleta");
  return s;
}

interface Contexto { barbearia_id: string; cliente_id: string | null; foto: string | null; ativo: boolean; nome: string | null }

async function contexto(token: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.rpc("foto_cliente_contexto", { _token: token, _segredo: segredo() });
  return { admin: supabaseAdmin, ctx: (data as unknown as Contexto | null) ?? null };
}

const tokenSchema = z.string().min(10).max(300);

/** Foto atual do cliente dono do link assinado (URL temporária). */
export const minhaFotoCliente = createServerFn({ method: "POST" })
  .inputValidator((i) => z.object({ token: tokenSchema }).parse(i))
  .handler(async ({ data }) => {
    const { admin, ctx } = await contexto(data.token);
    if (!ctx || !ctx.cliente_id) return { ok: false as const };
    let url: string | null = null;
    if (ctx.foto) url = (await admin.storage.from(BUCKET).createSignedUrl(ctx.foto, 3600)).data?.signedUrl ?? null;
    return { ok: true as const, ativo: ctx.ativo, url, nome: ctx.nome ?? "" };
  });

/** Envia a foto: só com o link assinado de um agendamento daquele WhatsApp. */
export const enviarFotoCliente = createServerFn({ method: "POST" })
  .inputValidator((i) => z.object({ token: tokenSchema, tipo: z.string().max(40), base64: z.string().min(10).max(7_500_000) }).parse(i))
  .handler(async ({ data }) => {
    const ext = TIPOS[data.tipo];
    if (!ext) return { ok: false as const, erro: "Use uma foto JPG, PNG ou WebP." };
    let bytes: Uint8Array;
    try { bytes = Uint8Array.from(atob(data.base64), (c) => c.charCodeAt(0)); } catch { return { ok: false as const, erro: "Arquivo inválido." }; }
    if (bytes.byteLength > MAX) return { ok: false as const, erro: "A foto deve ter até 5 MB." };
    const { admin, ctx } = await contexto(data.token);
    if (!ctx || !ctx.cliente_id) return { ok: false as const, erro: "Link inválido ou expirado." };
    if (!ctx.ativo) return { ok: false as const, erro: "Este estabelecimento não recebe fotos pela página." };
    const caminho = `${ctx.barbearia_id}/${ctx.cliente_id}/${crypto.randomUUID()}.${ext}`;
    const up = await admin.storage.from(BUCKET).upload(caminho, bytes, { contentType: data.tipo, upsert: false });
    if (up.error) return { ok: false as const, erro: "Não foi possível enviar agora." };
    const { data: antiga, error } = await admin.rpc("foto_cliente_por_token", { _token: data.token, _segredo: segredo(), _caminho: caminho });
    if (error) { await admin.storage.from(BUCKET).remove([caminho]); return { ok: false as const, erro: "Não foi possível salvar agora." }; }
    if (antiga) await admin.storage.from(BUCKET).remove([antiga as string]).catch(() => {});
    const url = (await admin.storage.from(BUCKET).createSignedUrl(caminho, 3600)).data?.signedUrl ?? null;
    return { ok: true as const, url };
  });

export const removerFotoClientePublico = createServerFn({ method: "POST" })
  .inputValidator((i) => z.object({ token: tokenSchema }).parse(i))
  .handler(async ({ data }) => {
    const { admin, ctx } = await contexto(data.token);
    if (!ctx || !ctx.cliente_id) return { ok: false as const, erro: "Link inválido ou expirado." };
    const { data: antiga, error } = await admin.rpc("foto_cliente_por_token", { _token: data.token, _segredo: segredo(), _caminho: null as unknown as string });
    if (error) return { ok: false as const, erro: /desativado/.test(error.message) ? "Este estabelecimento não recebe fotos pela página." : "Não foi possível remover agora." };
    if (antiga) await admin.storage.from(BUCKET).remove([antiga as string]).catch(() => {});
    return { ok: true as const };
  });
