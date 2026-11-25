// Regras de apresentação da fidelidade (seguro para navegador e servidor). O saldo oficial vem do banco.
import type { NomeModelo } from "./whatsapp-modelos";

export const META_PADRAO = 10;
export const RECOMPENSA_PADRAO = "1 serviço grátis";

export type TipoFidelidade = "fid_aniversario" | "fid_pontos" | "fid_faltam";

export const MODELO_DO_TIPO: Record<TipoFidelidade, NomeModelo> = {
  fid_aniversario: "operah_fid_aniversario",
  fid_pontos: "operah_fid_pontos",
  fid_faltam: "operah_fid_faltam",
};

export const ROTULO_FIDELIDADE: Record<TipoFidelidade, string> = {
  fid_aniversario: "Fidelidade · aniversário",
  fid_pontos: "Fidelidade · pontos",
  fid_faltam: "Fidelidade · visitas restantes",
};

/** Quantas trocas o saldo permite e quanto falta para a próxima. */
export function progresso(saldo: number, meta: number) {
  const m = Math.max(1, Math.floor(meta));
  const s = Math.max(0, Math.floor(saldo));
  return { trocas: Math.floor(s / m), faltam: s >= m ? 0 : m - s, pct: Math.min(100, Math.round((s / m) * 100)) };
}

export interface CandidatoFidelidade {
  tipo: TipoFidelidade; nome: string; profissional: string; barbearia: string; saldo: number; faltam: number; recompensa: string;
}

/** Parâmetros posicionais ({{1}}, {{2}}…) de cada modelo, na mesma ordem de MODELOS_WA. */
export function parametrosModelo(c: CandidatoFidelidade): string[] {
  const nome = c.nome.split(" ")[0] || c.nome;
  if (c.tipo === "fid_aniversario") return [nome, c.profissional, c.barbearia, String(c.saldo)];
  if (c.tipo === "fid_faltam") return [nome, String(c.faltam), c.recompensa, c.barbearia, c.profissional];
  return [nome, c.profissional, c.barbearia, String(c.saldo), c.recompensa];
}

/** Mensagem que o cliente recebe ao pedir "MEUS PONTOS" pelo próprio WhatsApp. */
export function respostaSaldo(r: { ativa: boolean; nome?: string | null; saldo?: number | null; meta?: number; recompensa?: string }) {
  if (!r.ativa) return "No momento não temos programa de fidelidade ativo.";
  if (!r.nome) return "Não encontrei um cadastro com este número. Seus pontos começam a contar a partir do primeiro atendimento concluído.";
  const saldo = r.saldo ?? 0, meta = r.meta ?? META_PADRAO, rec = r.recompensa ?? RECOMPENSA_PADRAO;
  const p = progresso(saldo, meta);
  const base = `Olá, ${r.nome.split(" ")[0]}! Você tem ${saldo} ${saldo === 1 ? "ponto" : "pontos"}.`;
  return p.faltam === 0
    ? `${base} Você já pode trocar ${meta} pontos por ${rec}. É só avisar a equipe no seu próximo atendimento.`
    : `${base} Faltam ${p.faltam} para ganhar ${rec}.`;
}

/** "MEUS PONTOS", "saldo", "pontos" = pedido de saldo. */
export function pedeSaldo(texto: string) {
  return /^\s*(meus\s+pontos|meu\s+saldo|saldo|pontos)\s*[.!?]*\s*$/i.test(texto);
}
