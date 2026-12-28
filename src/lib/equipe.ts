import { bancoNovo } from "./opcoes-servicos";

export interface AcessoEquipe {
  barbeiro_id: string;
  profissional: string;
  barbearia_id: string;
  barbearia: string;
  fuso: string;
  ver_agenda_equipe: boolean;
  ver_contato_cliente: boolean;
  alterar_status: boolean;
  ver_ganhos: boolean;
}

export interface ItemAgendaEquipe {
  id: string | null;
  meu: boolean;
  profissional: string;
  inicio: string;
  fim: string | null;
  status: string;
  cliente: string | null;
  whatsapp: string | null;
  servico: string | null;
  total: number | null;
  forma_pagamento: string | null;
}

export interface Meta {
  barbeiro_id: string;
  nome: string;
  meta_faturamento: number;
  meta_atendimentos: number;
  faturamento: number;
  atendimentos: number;
}

/** Chama uma função do banco; erro e `ok: false` viram exceção com a mensagem para a tela. */
export async function chamarEquipe<T>(fn: string, args: object = {}): Promise<T> {
  const { data, error } = await bancoNovo.rpc(fn, args);
  if (error) throw new Error(error.message.includes("assinatura") || error.message.includes("Pro") ? error.message : "Não foi possível concluir agora.");
  const r = data as { ok?: boolean; erro?: string } | null;
  if (r && r.ok === false) throw new Error(r.erro ?? "Não foi possível concluir.");
  return data as T;
}

// O convite sobrevive ao cadastro e à confirmação por e-mail no mesmo aparelho.
const CHAVE = "marrqa-convite";
export const guardarConvite = (codigo: string) => { try { localStorage.setItem(CHAVE, codigo); } catch { /* sem armazenamento */ } };
export const lerConvite = () => { try { return localStorage.getItem(CHAVE); } catch { return null; } };
export const limparConvite = () => { try { localStorage.removeItem(CHAVE); } catch { /* sem armazenamento */ } };

export const percentualDe = (feito: number, meta: number) => (meta > 0 ? Math.min(100, Math.round((feito / meta) * 100)) : null);
