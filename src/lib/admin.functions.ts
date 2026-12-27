import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type Ctx = { supabase: import("@supabase/supabase-js").SupabaseClient; userId: string };
type Resposta = { ok: true; id?: string; token?: string } | { ok: false; erro: string };
const falha = (erro: string): Resposta => ({ ok: false, erro });

async function servidorAdm(ctx: Ctx) {
  const { data } = await ctx.supabase.rpc("has_role", { _user_id: ctx.userId, _role: "admin" });
  if (data !== true) throw new Error("Sem acesso.");
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const registrar = async (acao: string, alvo: string) => {
    const { error } = await db.from("admin_registro" as never).insert({ adm_id: ctx.userId, acao, alvo } as never);
    if (error) throw new Error(error.message); // sem registro, sem ação
  };
  return { db, registrar };
}

const id = z.string().uuid();
const senha = z.string().min(8, "A senha precisa de pelo menos 8 caracteres.").max(72);

/** Contas de login. Quem é adm só pode ser alterado depois de perder o papel de adm. */
export const contaAdm = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.discriminatedUnion("acao", [
    z.object({ acao: z.literal("criar"), email: z.string().trim().toLowerCase().email().max(254), nome: z.string().trim().max(120), senha }),
    z.object({ acao: z.literal("senha"), id, senha }),
    z.object({ acao: z.literal("confirmar"), id }),
    z.object({ acao: z.literal("bloquear"), id, bloqueado: z.boolean() }),
    z.object({ acao: z.literal("excluir"), id }),
  ]).parse(i))
  .handler(async ({ data, context }): Promise<Resposta> => {
    const { db, registrar } = await servidorAdm(context as Ctx);
    if (data.acao === "criar") {
      await registrar("criar_usuario", data.email);
      const { data: r, error } = await db.auth.admin.createUser({ email: data.email, password: data.senha, email_confirm: true, user_metadata: { nome: data.nome } });
      if (error) return falha(error.code === "email_exists" ? "Já existe um usuário com esse e-mail." : error.code === "weak_password" ? "Escolha uma senha mais forte." : "Não foi possível criar o usuário.");
      return { ok: true, id: r.user.id };
    }
    const { data: alvoAdm, error: e1 } = await db.rpc("has_role", { _user_id: data.id, _role: "admin" });
    if (e1 || alvoAdm) return falha("Este usuário é adm. Tire o acesso de adm antes.");
    if (data.acao === "excluir") {
      const { data: donas, error } = await db.from("barbearias").select("id").eq("owner_id", data.id).limit(1);
      if (error || donas.length) return falha("Exclua o estabelecimento deste usuário antes.");
    }
    await registrar(`usuario_${data.acao}${data.acao === "bloquear" && !data.bloqueado ? "_desfazer" : ""}`, data.id);
    const adm = db.auth.admin;
    const { error } = data.acao === "excluir" ? await adm.deleteUser(data.id)
      : await adm.updateUserById(data.id, data.acao === "senha" ? { password: data.senha }
        : data.acao === "confirmar" ? { email_confirm: true }
        : { ban_duration: data.bloqueado ? "876000h" : "none" });
    return error ? falha(error.code === "weak_password" ? "Escolha uma senha mais forte." : "Não foi possível salvar.") : { ok: true };
  });

/** Código de uso único para o adm abrir o painel como o dono do estabelecimento. */
export const entrarComoDono = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ barbearia_id: id }).parse(i))
  .handler(async ({ data, context }): Promise<Resposta> => {
    const { db, registrar } = await servidorAdm(context as Ctx);
    const { data: b } = await db.from("barbearias").select("owner_id").eq("id", data.barbearia_id).maybeSingle();
    if (!b?.owner_id) return falha("Este estabelecimento está sem dono.");
    const { data: u } = await db.auth.admin.getUserById(b.owner_id);
    if (!u.user?.email) return falha("O dono não tem e-mail cadastrado.");
    if (!u.user.email_confirmed_at) return falha("Confirme o e-mail do dono em Usuários antes de entrar.");
    const { data: ehAdm, error: e1 } = await db.rpc("has_role", { _user_id: b.owner_id, _role: "admin" });
    if (e1 || (ehAdm && b.owner_id !== (context as Ctx).userId)) return falha("O dono também é adm.");
    await registrar("entrar_como_dono", data.barbearia_id);
    const { data: l, error } = await db.auth.admin.generateLink({ type: "magiclink", email: u.user.email });
    return error ? falha("Não foi possível abrir o painel.") : { ok: true, token: l.properties.hashed_token };
  });

/** Exclui o estabelecimento e desliga o WhatsApp dele. */
export const excluirCliente = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ barbearia_id: id, slug: z.string().min(1).max(80) }).parse(i))
  .handler(async ({ data, context }): Promise<Resposta> => {
    await servidorAdm(context as Ctx);
    const { error } = await (context as Ctx).supabase.rpc("admin_excluir_barbearia", { _id: data.barbearia_id, _slug: data.slug });
    if (error) return falha(error.code === "P0001" ? error.message : "Não foi possível excluir.");
    const { chamarWorker } = await import("./whatsapp.server");
    await chamarWorker("DELETE", `/sessoes/${data.barbearia_id}`).catch((e) => console.error("desligar WhatsApp do cliente excluído", e));
    return { ok: true };
  });

export type ProvedorIA = { final: string; atualizado_em: string } | null;

/** Nunca devolve a chave: só os 4 últimos caracteres. */
export const lerProvedorIA = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ provedor: ProvedorIA; doServidor: boolean; modelo: string }> => {
    const { db } = await servidorAdm(context as Ctx);
    const { MODELO_IA } = await import("./chave-ia.server");
    const { data, error } = await db.from("provedor_ia" as never).select("final, atualizado_em").eq("provedor", "openai").maybeSingle();
    if (error) throw new Error(error.message);
    return { provedor: data as ProvedorIA, doServidor: !!process.env["OPENAI_API_KEY"], modelo: MODELO_IA };
  });

/** Testa a chave numa chamada mínima à OpenAI antes de guardar; null apaga. */
export const salvarProvedorIA = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ chave: z.string().trim().regex(/^sk-[\w-]{20,300}$/, "Chave inválida.").nullable() }).parse(i))
  .handler(async ({ data, context }): Promise<{ ok: true; aviso?: string } | { ok: false; erro: string }> => {
    const { db, registrar } = await servidorAdm(context as Ctx);
    const { cifrar, esquecerChaveIA, MODELO_IA } = await import("./chave-ia.server");
    if (data.chave === null) {
      await registrar("remover_chave_ia", "openai");
      const { error } = await db.from("provedor_ia" as never).delete().eq("provedor", "openai");
      esquecerChaveIA();
      return error ? { ok: false, erro: "Não foi possível remover." } : { ok: true };
    }
    const r = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { authorization: `Bearer ${data.chave}`, "content-type": "application/json" },
      body: JSON.stringify({ model: MODELO_IA, input: "oi", max_output_tokens: 16, store: false }),
      signal: AbortSignal.timeout(25_000),
    }).catch(() => null);
    if (!r) return { ok: false, erro: "A OpenAI não respondeu. Tente de novo." };
    if (r.status === 401) return { ok: false, erro: "A OpenAI recusou esta chave. Confira se copiou inteira." };
    if (r.status === 403 || r.status === 404) return { ok: false, erro: `Esta chave não tem acesso ao modelo ${MODELO_IA}.` };
    if (r.status === 400) return { ok: false, erro: `A OpenAI recusou o teste com o modelo ${MODELO_IA}.` };
    await registrar("salvar_chave_ia", "openai");
    const { error } = await db.from("provedor_ia" as never)
      .upsert({ provedor: "openai", chave_cifrada: cifrar(data.chave), final: data.chave.slice(-4), atualizado_em: new Date().toISOString() } as never);
    if (error) return { ok: false, erro: "Não foi possível guardar a chave." };
    esquecerChaveIA();
    if (r.ok) return { ok: true };
    return { ok: true, aviso: r.status === 429 ? "Chave salva, mas a OpenAI recusou o teste por limite ou falta de crédito. Confira o saldo da conta." : "Chave salva, mas a OpenAI estava instável e o teste não terminou." };
  });
