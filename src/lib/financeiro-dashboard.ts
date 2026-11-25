export type DiaFinanceiro = { dia: string; servicos: number; loja: number; atendimentos: number };

export function serieComparativa(atual: DiaFinanceiro[], anterior: DiaFinanceiro[]) {
  return atual.map((dia, i) => ({
    ...dia,
    servicos: Number(dia.servicos),
    loja: Number(dia.loja),
    total: Number(dia.servicos) + Number(dia.loja),
    anterior: anterior[i] ? Number(anterior[i].servicos) + Number(anterior[i].loja) : null,
  }));
}

export function variacaoFinanceira(atual: number, anterior: number) {
  return anterior === 0 ? (atual === 0 ? 0 : null) : (atual - anterior) / Math.abs(anterior) * 100;
}

export function despesasPorCategoria(despesas: { categoria: string; valor: number | string }[]) {
  const categorias = new Map<string, number>();
  for (const despesa of despesas) {
    const nome = despesa.categoria || "Outros";
    categorias.set(nome, (categorias.get(nome) ?? 0) + Number(despesa.valor));
  }
  return [...categorias].map(([nome, valor]) => ({ nome, valor })).sort((a, b) => b.valor - a.valor);
}

export function rankingPor<T>(linhas: T[], valor: (linha: T) => number, limite = 10): T[] {
  return [...linhas].sort((a, b) => valor(b) - valor(a)).slice(0, limite);
}

export function participacao(quantidade: number, total: number): number {
  return total > 0 ? quantidade / total * 100 : 0;
}