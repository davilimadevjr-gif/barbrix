import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { contaAdm, entrarComoDono } from "./admin.functions";

// types.ts é gerado e ainda não conhece as funções admin_*
export const rpcAdm = supabase.rpc.bind(supabase) as unknown as (nome: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>;

/** Mensagens P0001 são escritas para a tela; o resto vira texto genérico. */
export const erroAdm = (e: { message: string; code?: string }) => (e.code === "P0001" ? e.message : "Não foi possível salvar.");

export interface Usuario {
  id: string; email: string | null; nome: string; criado_em: string; ultimo_acesso: string | null;
  confirmado: boolean; bloqueado: boolean; google: boolean; adm: boolean; estabelecimentos: string[];
}

export async function lerUsuarios() {
  const { data, error } = await rpcAdm("admin_usuarios");
  if (error) throw new Error(error.message);
  return data as Usuario[];
}

/** Chama contaAdm e mostra o resultado. Devolve o id criado (ou "") se deu certo, null se não. */
export async function conta(data: NonNullable<Parameters<typeof contaAdm>[0]>["data"], sucesso = "Salvo.") {
  const r = await contaAdm({ data }).catch(() => ({ ok: false as const, erro: "Não foi possível salvar." }));
  if (!r.ok) { toast.error(r.erro); return null; }
  toast.success(sucesso);
  return r.id ?? "";
}

// A sessão do adm espera nesta aba enquanto ele usa o painel do cliente.
const CHAVE = "marrqa-sessao-adm";
export const visitandoComoAdm = () => typeof window !== "undefined" && !!sessionStorage.getItem(CHAVE);
const esquecerSessaoAdm = () => sessionStorage.removeItem(CHAVE);

export async function abrirPainelDoCliente(barbeariaId: string) {
  const { data: { session } } = await supabase.auth.getSession();
  const r = await entrarComoDono({ data: { barbearia_id: barbeariaId } }).catch(() => ({ ok: false as const, erro: "Não foi possível abrir o painel." }));
  if (!r.ok || !r.token || !session) { toast.error(r.ok ? "Não foi possível abrir o painel." : r.erro); return; }
  sessionStorage.setItem(CHAVE, JSON.stringify({ access_token: session.access_token, refresh_token: session.refresh_token }));
  const { error } = await supabase.auth.verifyOtp({ token_hash: r.token, type: "magiclink" });
  if (error) { esquecerSessaoAdm(); toast.error("Não foi possível abrir o painel."); return; }
  window.location.assign("/painel"); // recarrega: nenhum dado do adm fica em memória
}

export async function voltarAoAdm() {
  const guardada = sessionStorage.getItem(CHAVE);
  await supabase.auth.signOut({ scope: "local" });
  esquecerSessaoAdm();
  const { error } = guardada ? await supabase.auth.setSession(JSON.parse(guardada)) : { error: true };
  window.location.assign(error ? "/auth" : "/admin");
}
