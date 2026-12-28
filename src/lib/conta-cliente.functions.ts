import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { assinar, criarSessao, lerSessao } from "./sessao-cliente";

export interface ReservaCliente {
  id: string;
  inicio: string;
  status: string;
  total: number;
  servico: string | null;
  servico_id: string | null;
  profissional: string | null;
  token: string | null;
  pode_avaliar?: boolean;
}

function segredo() {
  const s = process.env["AGENDA_TOKEN_SECRET"];
  if (!s) throw new Error("Configuração do servidor incompleta");
  return s;
}

// As funções da conta não estão nos tipos gerados do banco.
type Rpc = (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
async function banco(): Promise<Rpc> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return (fn, args) => (supabaseAdmin.rpc as unknown as Rpc).call(supabaseAdmin, fn, args);
}

const slug = z.string().min(1).max(80);
const telefone = z.string().min(8).max(25);
const falha = { ok: false as const, erro: "Não foi possível agora. Tente de novo em instantes." };

/** Manda um código de 6 dígitos pelo WhatsApp do estabelecimento. A resposta não diz se o número é cliente. */
export const pedirCodigo = createServerFn({ method: "POST" })
  .inputValidator((i) => z.object({ slug, telefone, captcha: z.string().max(4096).default("") }).parse(i))
  .handler(async ({ data }) => {
    const ip = getRequestHeader("x-forwarded-for")?.split(",").at(-1)?.trim() || "desconhecido";
    const { captchaValido } = await import("./captcha.server");
    if (!(await captchaValido(data.captcha, ip))) return { ok: false as const, erro: "Não conseguimos confirmar que você não é um robô. Tente de novo." };

    const n = crypto.getRandomValues(new Uint32Array(1))[0]! % 1_000_000;
    const codigo = String(n).padStart(6, "0");
    const rpc = await banco();
    const { telefoneCanonico } = await import("./telefone");
    const { data: r, error } = await rpc("solicitar_codigo_cliente", {
      _slug: data.slug,
      _telefone: data.telefone,
      _codigo_hash: await assinar(segredo(), "codigo", `${data.slug}|${telefoneCanonico(data.telefone)}|${codigo}`),
      _ip_hash: await assinar(segredo(), "ip", ip),
    });
    if (error) return falha;
    const pedido = r as { ok: boolean; erro?: string; enviar?: boolean; barbearia_id?: string; telefone?: string };
    if (!pedido.ok) return { ok: false as const, erro: pedido.erro ?? falha.erro };

    const { conectadoWA, enviarWA } = await import("./whatsapp.server");
    // Conferido para qualquer número, para a mensagem não revelar quem é cliente.
    if (!(await conectadoWA(pedido.barbearia_id!))) return { ok: false as const, erro: "O WhatsApp do estabelecimento está desconectado. Fale direto com a equipe." };
    // Sem esperar o envio: o tempo de resposta também revelaria quem é cliente.
    if (pedido.enviar) void enviarWA(pedido.barbearia_id!, pedido.telefone!, `Seu código de acesso é ${codigo}. Vale por 10 minutos. Se não foi você que pediu, ignore esta mensagem.`);
    return { ok: true as const };
  });

export const confirmarCodigo = createServerFn({ method: "POST" })
  .inputValidator((i) => z.object({ slug, telefone, codigo: z.string().regex(/^\d{6}$/) }).parse(i))
  .handler(async ({ data }) => {
    const rpc = await banco();
    const { telefoneCanonico } = await import("./telefone");
    const tel = telefoneCanonico(data.telefone);
    const { data: ok, error } = await rpc("confirmar_codigo_cliente", {
      _slug: data.slug,
      _telefone: tel,
      _codigo_hash: await assinar(segredo(), "codigo", `${data.slug}|${tel}|${data.codigo}`),
    });
    if (error) return falha;
    if (ok !== true) return { ok: false as const, erro: "Código errado ou vencido. Confira ou peça outro." };
    return { ok: true as const, sessao: await criarSessao(segredo(), { slug: data.slug, telefone: tel }) };
  });

export const minhasReservas = createServerFn({ method: "POST" })
  .inputValidator((i) => z.object({ slug, sessao: z.string().min(10).max(600) }).parse(i))
  .handler(async ({ data }) => {
    const s = await lerSessao(segredo(), data.sessao);
    if (!s || s.slug !== data.slug) return { ok: false as const, expirada: true };
    const rpc = await banco();
    const { data: r, error } = await rpc("reservas_do_cliente", { _slug: s.slug, _telefone: s.telefone, _segredo: segredo() });
    if (error) return { ok: false as const, expirada: false };
    return { ok: true as const, telefone: s.telefone, reservas: r as ReservaCliente[] };
  });
