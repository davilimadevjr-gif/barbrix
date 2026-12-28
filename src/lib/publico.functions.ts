import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import type { Barbearia, Barbeiro, BarbeiroServico, Bloqueio, Horario, Produto, RespostaAgenda, Servico } from "./tipos";

function clientePublico() {
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
  return createClient<Database>(process.env["SUPABASE_URL"]!, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) {
          h.delete("Authorization");
        }
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
}

export interface PlanoPublico {
  id: string;
  tipo: "assinatura" | "pacote";
  nome: string;
  descricao: string;
  preco: number;
  duracao_dias: number;
  servicos: { servico_id: string; nome: string; quantidade: number | null }[];
}

export interface CatalogoPublico {
  barbearia: Barbearia;
  barbeiros: Barbeiro[];
  servicos: Servico[];
  produtos: Produto[];
  horarios: Horario[];
  bloqueios: Bloqueio[];
  barbeiro_servicos: BarbeiroServico[];
  planos: PlanoPublico[];
  captchaSiteKey: string;
}

// Só o último endereço vem do nosso proxy; os anteriores podem ser forjados pelo visitante.
// Limite conhecido: supõe um proxy só. Com Cloudflare na frente, configure o proxy para repassar o IP real.
const ipDoCliente = () => getRequestHeader("x-forwarded-for")?.split(",").at(-1)?.trim() || "desconhecido";

/** Só os dados que a página pública precisa (sem comissão, dono ou motivo de bloqueio). */
export const getBarbeariaPublica = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ slug: z.string().min(1).max(80) }).parse(input))
  .handler(async ({ data }) => {
    const { data: catalogo, error } = await clientePublico().rpc("catalogo_publico", {
      _slug: data.slug,
    });
    if (error) throw new Error("Não foi possível carregar o estabelecimento");
    if (!catalogo) return null;
    return {
      ...(catalogo as unknown as Omit<CatalogoPublico, "captchaSiteKey">),
      captchaSiteKey: process.env["TURNSTILE_SITE_KEY"] ?? "",
    } as CatalogoPublico;
  });

async function hash(valor: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`barbrix:${valor}`));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Segredo do link assinado. Só existe no servidor; nunca é logado nem devolvido. */
function segredoToken() {
  const s = process.env["AGENDA_TOKEN_SECRET"];
  if (!s) throw new Error("Configuração do servidor incompleta");
  return s;
}

const FALHA = { ok: false as const, codigo: "erro", erro: "Não foi possível concluir agora. Tente novamente." };

function resposta(r: unknown) {
  const res = r as RespostaAgenda | null;
  if (!res?.ok) return { ok: false as const, codigo: res?.codigo ?? "erro", erro: res?.erro ?? "Não foi possível concluir." };
  return { ...res, ok: true as const };
}

const itensPedido = z
  .array(z.object({ servico_id: z.string().uuid(), variacao_id: z.string().uuid().nullable().optional(), adicionais: z.array(z.string().uuid()).max(10).default([]) }))
  .min(1)
  .max(5);

const dataHora = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);

/** Horários livres da página pública (o banco calcula tudo: expediente, folgas, duração, antecedência, fuso). */
export const buscarHorariosPublico = createServerFn({ method: "GET" })
  .inputValidator((input) =>
    z
      .object({
        slug: z.string().min(1).max(80),
        servico_id: z.string().uuid(),
        barbeiro_id: z.string().uuid().nullable(),
        data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        itens: itensPedido.optional(),
        /** Remarcação: vale a duração já reservada. */
        agendamento: z.string().uuid().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { data: linhas, error } = await clientePublico().rpc("buscar_horarios_publico", {
      _slug: data.slug,
      _servico_id: data.servico_id,
      _barbeiro_id: data.barbeiro_id as string,
      _data: data.data,
      ...(data.itens ? { _itens: data.itens } : {}),
      ...(data.agendamento ? { _agendamento: data.agendamento } : {}),
    } as never);
    if (error) return { ok: false as const, horarios: [] as { horario: string; inicio: string }[] };
    return {
      ok: true as const,
      horarios: ((linhas ?? []) as { horario: string; inicio: string }[]).map((l) => ({
        horario: l.horario,
        inicio: l.inicio,
      })),
    };
  });

/**
 * Agendamento da página pública. A barbearia é encontrada pelo link (slug) no banco;
 * preço, disponibilidade e limites ficam em criar_agendamento. Devolve o link assinado.
 */
export const agendarPublico = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        slug: z.string().min(1).max(80),
        barbeiro_id: z.string().uuid().nullable(),
        servico_id: z.string().uuid(),
        produto_id: z.string().uuid().nullable(),
        itens: itensPedido.optional(),
        cupom: z.string().max(20).optional(),
        data_hora: dataHora,
        cliente: z.string().trim().min(1).max(120),
        whatsapp: z.string().trim().max(30),
        captcha: z.string().max(4096).default(""),
        aniversario: z.object({ dia: z.number().int().min(1).max(31), mes: z.number().int().min(1).max(12) }).nullable().default(null),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const ip = ipDoCliente();
    if (!(await (await import("./captcha.server")).captchaValido(data.captcha, ip))) {
      return { ok: false as const, codigo: "captcha", erro: "Não conseguimos confirmar que você não é um robô. Tente de novo." };
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: r, error } = await supabaseAdmin.rpc("criar_agendamento", {
      _slug: data.slug,
      _barbeiro_id: data.barbeiro_id as string,
      _servico_id: data.servico_id,
      _produto_id: data.produto_id as string,
      _data_hora: data.data_hora,
      _cliente: data.cliente,
      _whatsapp: data.whatsapp,
      _chave_ip: await hash(ip),
      _segredo: segredoToken(),
      ...(data.itens ? { _itens: data.itens } : {}),
      ...(data.cupom ? { _cupom: data.cupom } : {}),
    } as never);
    if (error) return FALHA;
    const res = resposta(r);
    if (!res.ok) return res;
    if (data.aniversario && res.token) {
      // só grava se o cliente ainda não tem aniversário (o banco garante)
      await supabaseAdmin.rpc("aniversario_por_token", { _token: res.token, _segredo: segredoToken(), _dia: data.aniversario.dia, _mes: data.aniversario.mes }).then(() => {}, () => {});
    }
    const { enviarPushBarbearia } = await import("./push.functions");
    const barbeariaId = (r as { barbearia_id?: string }).barbearia_id;
    if (barbeariaId) await enviarPushBarbearia(barbeariaId).catch(() => {});
    let precisaAniversario = false;
    if (res.token) {
      const { data: p } = await supabaseAdmin.rpc("aniversario_pendente_por_token", { _token: res.token, _segredo: segredoToken() });
      precisaAniversario = p === true;
    }
    return { ok: true as const, total: Number(res.total ?? 0), token: res.token ?? "", barbeiro_id: res.barbeiro_id ?? null, precisaAniversario };
  });

export interface DetalhesAgendamento {
  ok: true;
  id: string;
  status: string;
  inicio: string;
  data_hora: string;
  cliente: string;
  total: number;
  servico: { id: string | null; nome: string | null; duracao: number | null };
  barbeiro: { id: string | null; nome: string | null };
  barbearia: {
    nome: string;
    slug: string;
    whatsapp: string;
    fuso: string;
    cor_destaque: string;
    prazo_cancelamento_min: number;
    antecedencia_max_dias: number;
  };
  pode_alterar: boolean;
  motivo: string | null;
}

const token = z.string().min(10).max(200);

/** Detalhes do agendamento pelo link assinado (sem login). */
export const detalhesPorToken = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ token }).parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: r, error } = await supabaseAdmin.rpc("detalhes_agendamento", {
      _token: data.token,
      _segredo: segredoToken(),
    });
    if (error) return FALHA;
    const res = r as { ok: boolean; codigo?: string; erro?: string };
    if (!res?.ok) return { ok: false as const, codigo: res?.codigo ?? "erro", erro: res?.erro ?? "Link inválido." };
    return r as unknown as DetalhesAgendamento;
  });

export const cancelarPorToken = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ id: z.string().uuid(), token }).parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: r, error } = await supabaseAdmin.rpc("cancelar_agendamento", {
      _id: data.id,
      _token: data.token,
      _telefone: null as unknown as string,
      _segredo: segredoToken(),
    });
    if (error) return FALHA;
    return resposta(r);
  });

export const remarcarPorToken = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ id: z.string().uuid(), token, data_hora: dataHora }).parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: r, error } = await supabaseAdmin.rpc("remarcar_agendamento", {
      _id: data.id,
      _token: data.token,
      _telefone: null as unknown as string,
      _data_hora: data.data_hora,
      _segredo: segredoToken(),
    });
    if (error) return FALHA;
    const res = resposta(r);
    if (!res.ok) return res;
    return { ok: true as const, token: res.token ?? "" };
  });

/**
 * Pedido da loja pública. O estabelecimento vem do link (slug); preço e estoque são lidos no banco
 * por pedido_publico. O dono recebe aviso no celular.
 */
export const pedirProdutosPublico = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        slug: z.string().min(1).max(80),
        itens: z.array(z.object({ produto_id: z.string().uuid(), quantidade: z.number().int().min(1).max(50) })).min(1).max(30),
        cliente: z.string().trim().min(2).max(120),
        whatsapp: z.string().trim().min(8).max(30),
        entrega: z.enum(["retirar", "agendamento"]),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const ip = ipDoCliente();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: r, error } = await supabaseAdmin.rpc("pedido_publico", {
      _slug: data.slug,
      _itens: data.itens,
      _cliente: data.cliente,
      _whatsapp: data.whatsapp,
      _entrega: data.entrega,
      _chave_ip: await hash(ip),
    });
    if (error || !r) return { ok: false as const, erro: "Não foi possível registrar o pedido. Tente de novo." };
    const res = r as { ok: boolean; erro?: string; numero?: number; total?: number; barbearia_id?: string; whatsapp?: string };
    if (!res.ok) return { ok: false as const, erro: res.erro ?? "Não foi possível registrar o pedido." };
    if (res.barbearia_id) {
      const { enviarPushBarbearia } = await import("./push.functions");
      const total = Number(res.total ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
      await enviarPushBarbearia(res.barbearia_id, { title: `Novo pedido #${res.numero}`, body: `${data.cliente} · ${total}`, url: "/painel/produtos", tag: "pedido-loja" }).catch(() => {});
    }
    return { ok: true as const, numero: Number(res.numero), total: Number(res.total ?? 0), whatsapp: res.whatsapp ?? "" };
  });

/** Cartão pós-agendamento: exige o link assinado do agendamento; grava só se não houver data. */
export const salvarAniversarioPublico = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ token: z.string().min(10).max(300), dia: z.number().int().min(1).max(31), mes: z.number().int().min(1).max(12) }).parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: ok, error } = await supabaseAdmin.rpc("aniversario_por_token", { _token: data.token, _segredo: segredoToken(), _dia: data.dia, _mes: data.mes });
    if (error) return { ok: false as const, erro: /desativada/.test(error.message) ? "Este estabelecimento não coleta aniversário pela página." : /inválida/.test(error.message) ? "Data inválida." : "Não foi possível salvar agora." };
    return { ok: true as const, gravado: !!ok };
  });
