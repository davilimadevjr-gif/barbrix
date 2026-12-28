import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { assinar, lerSessao } from "./sessao-cliente";

export interface PromocaoPublica {
  id: string;
  nome: string;
  tipo: "percentual" | "valor";
  valor: number;
  dias_semana: number[];
  hora_inicio: string | null;
  hora_fim: string | null;
  data_fim: string | null;
  servicos: string[];
}
export interface Vitrine {
  promocoes: PromocaoPublica[];
  total: number;
  media: number | null;
  avaliacoes: { id: string; nome: string; nota: number; comentario: string; resposta: string; created_at: string }[];
}

type Resposta = { data: unknown; error: { message: string } | null };
type Rpc = (fn: string, args: object) => Promise<Resposta>;
// Funções das migrações 0042 ainda não estão nos tipos gerados.
async function banco(): Promise<Rpc> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return (fn, args) => (supabaseAdmin.rpc as unknown as Rpc).call(supabaseAdmin, fn, args);
}
function segredo() {
  const s = process.env["AGENDA_TOKEN_SECRET"];
  if (!s) throw new Error("Configuração do servidor incompleta");
  return s;
}
const chaveIp = () => assinar(segredo(), "ip", getRequestHeader("x-forwarded-for")?.split(",").at(-1)?.trim() || "desconhecido");

const slug = z.string().min(1).max(80);
const itens = z.array(z.object({ servico_id: z.string().uuid(), variacao_id: z.string().uuid().nullish(), adicionais: z.array(z.string().uuid()).max(10).default([]) })).min(1).max(5);
const falha = { ok: false as const, erro: "Não foi possível agora. Tente de novo em instantes." };

/** Sem a migração aplicada a página segue funcionando, só sem promoções e avaliações. */
export const vitrinePublica = createServerFn({ method: "GET" })
  .inputValidator((i) => z.object({ slug }).parse(i))
  .handler(async ({ data }) => {
    const { data: r, error } = await (await banco())("vitrine_publica", { _slug: data.slug });
    return error ? null : (r as Vitrine | null);
  });

export const previaDesconto = createServerFn({ method: "POST" })
  .inputValidator((i) => z.object({ slug, barbeiro_id: z.string().uuid().nullable(), itens, data_hora: z.string().max(20), cupom: z.string().max(20).default("") }).parse(i))
  .handler(async ({ data }) => {
    const { data: r, error } = await (await banco())("previa_desconto", {
      _slug: data.slug, _barbeiro_id: data.barbeiro_id, _itens: data.itens, _data_hora: data.data_hora, _cupom: data.cupom, _chave_ip: await chaveIp(),
    });
    if (error) return falha;
    return r as { ok: boolean; erro?: string; desconto?: number; nome?: string | null };
  });

export const entrarListaEspera = createServerFn({ method: "POST" })
  .inputValidator((i) => z.object({
    slug, cliente: z.string().trim().min(2).max(120), telefone: z.string().max(30), servico_id: z.string().uuid(),
    barbeiro_id: z.string().uuid().nullable(), data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), captcha: z.string().max(4096).default(""),
  }).parse(i))
  .handler(async ({ data }) => {
    const { captchaValido } = await import("./captcha.server");
    if (!(await captchaValido(data.captcha, getRequestHeader("x-forwarded-for")?.split(",").at(-1)?.trim() || ""))) {
      return { ok: false as const, erro: "Não conseguimos confirmar que você não é um robô. Tente de novo." };
    }
    const { data: r, error } = await (await banco())("entrar_lista_espera", {
      _slug: data.slug, _cliente: data.cliente, _telefone: data.telefone, _servico_id: data.servico_id,
      _barbeiro_id: data.barbeiro_id, _data: data.data, _chave_ip: await chaveIp(),
    });
    return error ? falha : (r as { ok: boolean; erro?: string });
  });

export const avaliarAtendimento = createServerFn({ method: "POST" })
  .inputValidator((i) => z.object({ slug, sessao: z.string().min(10).max(600), agendamento: z.string().uuid(), nota: z.number().int().min(1).max(5), comentario: z.string().max(600).default("") }).parse(i))
  .handler(async ({ data }) => {
    const s = await lerSessao(segredo(), data.sessao);
    if (!s || s.slug !== data.slug) return { ok: false as const, erro: "Sua sessão expirou. Entre de novo." };
    const { data: r, error } = await (await banco())("avaliar_atendimento", {
      _slug: s.slug, _telefone: s.telefone, _agendamento: data.agendamento, _nota: data.nota, _comentario: data.comentario,
    });
    return error ? falha : (r as { ok: boolean; erro?: string });
  });
