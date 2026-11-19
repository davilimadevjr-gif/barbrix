import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import type { Barbearia, Barbeiro, Bloqueio, Horario, Produto, Servico } from "./tipos";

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

export interface CatalogoPublico {
  barbearia: Barbearia;
  barbeiros: Barbeiro[];
  servicos: Servico[];
  produtos: Produto[];
  horarios: Horario[];
  bloqueios: Bloqueio[];
  captchaSiteKey: string;
}

/** Só os dados que a página pública precisa (sem comissão, dono ou motivo de bloqueio). */
export const getBarbeariaPublica = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ slug: z.string().min(1).max(80) }).parse(input))
  .handler(async ({ data }) => {
    const { data: catalogo, error } = await clientePublico().rpc("catalogo_publico", {
      _slug: data.slug,
    });
    if (error) throw new Error("Não foi possível carregar a barbearia");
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

async function captchaValido(token: string, ip: string) {
  const segredo = process.env["TURNSTILE_SECRET_KEY"];
  if (!segredo) return true; // captcha ainda não configurado
  if (!token) return false;
  const corpo = new FormData();
  corpo.set("secret", segredo);
  corpo.set("response", token);
  if (ip) corpo.set("remoteip", ip);
  const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body: corpo,
  });
  const j = (await r.json()) as { success?: boolean };
  return j.success === true;
}

/**
 * Agendamento da página pública. A barbearia é encontrada pelo link (slug) no banco,
 * o preço é calculado no banco e as regras de agenda e limites ficam em agendar_publico.
 */
export const agendarPublico = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        slug: z.string().min(1).max(80),
        barbeiro_id: z.string().uuid().nullable(),
        servico_id: z.string().uuid(),
        produto_id: z.string().uuid().nullable(),
        data_hora: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
        cliente: z.string().trim().min(1).max(120),
        whatsapp: z.string().trim().max(30),
        captcha: z.string().max(4096).default(""),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const ip =
      getRequestHeader("cf-connecting-ip") ??
      getRequestHeader("x-forwarded-for")?.split(",")[0]?.trim() ??
      "desconhecido";
    if (!(await captchaValido(data.captcha, ip))) {
      return { ok: false as const, erro: "Não conseguimos confirmar que você não é um robô. Tente de novo." };
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: r, error } = await supabaseAdmin.rpc("agendar_publico", {
      _slug: data.slug,
      _barbeiro_id: data.barbeiro_id as string,
      _servico_id: data.servico_id,
      _produto_id: data.produto_id as string,
      _data_hora: data.data_hora,
      _cliente: data.cliente,
      _whatsapp: data.whatsapp,
      _chave_ip: await hash(ip),
    });
    if (error) return { ok: false as const, erro: "Não foi possível agendar agora. Tente novamente." };
    const res = r as { ok: boolean; erro?: string; barbearia_id?: string; total?: number };
    if (!res.ok) return { ok: false as const, erro: res.erro ?? "Não foi possível agendar." };
    const { enviarPushBarbearia } = await import("./push.functions");
    await enviarPushBarbearia(res.barbearia_id!).catch(() => {});
    return { ok: true as const, total: Number(res.total ?? 0) };
  });
