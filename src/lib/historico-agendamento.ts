export interface RegistroHistorico {
  id: number;
  acao: "criado" | "alterado";
  mudancas: Record<string, unknown>;
  autor: string | null;
  created_at: string;
}

const STATUS: Record<string, string> = {
  pendente: "pendente",
  confirmado: "confirmado",
  concluido: "concluído",
  cancelado: "cancelado",
  falta: "não compareceu",
};

/** Transforma uma linha do histórico em frases curtas. */
export function descreverMudancas(
  h: RegistroHistorico,
  servicos: { id: string; nome: string }[],
  barbeiros: { id: string; nome: string }[],
  fuso: string,
): string[] {
  if (h.acao === "criado") return ["Agendamento criado"];
  const nome = (lista: { id: string; nome: string }[], id: unknown) => lista.find((x) => x.id === id)?.nome ?? "—";
  const quando = (v: unknown) =>
    typeof v === "string"
      ? new Date(v).toLocaleString("pt-BR", { timeZone: fuso, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
      : "—";
  const formatar: Record<string, [string, (v: unknown) => string]> = {
    status: ["Status", (v) => STATUS[String(v)] ?? String(v)],
    inicio: ["Horário", quando],
    barbeiro_id: ["Profissional", (v) => nome(barbeiros, v)],
    servico_id: ["Serviço", (v) => nome(servicos, v)],
    total: ["Valor", (v) => Number(v ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })],
    forma_pagamento: ["Pagamento", (v) => (v ? String(v) : "não informado")],
  };
  return Object.entries(h.mudancas).flatMap(([campo, par]) => {
    const f = formatar[campo];
    return f && Array.isArray(par) ? [`${f[0]}: ${f[1](par[0])} → ${f[1](par[1])}`] : [];
  });
}
