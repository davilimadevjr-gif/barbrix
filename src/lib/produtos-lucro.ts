/** Cálculos de lucro de produto (apresentação). Valores em reais, arredondados a centavos. */
const c = (n: number) => Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;

export interface LucroEstoque {
  lucroUnitario: number;
  margem: number; // % sobre o preço de venda
  investimento: number;
  valorPotencial: number;
  lucroPotencial: number;
}

export function lucroEstoque(custo: number, venda: number, estoque: number): LucroEstoque {
  const q = Math.max(0, Math.floor(estoque || 0));
  const lucroUnitario = c(venda - custo);
  return {
    lucroUnitario,
    margem: venda > 0 ? Math.round((lucroUnitario / venda) * 1000) / 10 : 0,
    investimento: c(custo * q),
    valorPotencial: c(venda * q),
    lucroPotencial: c(lucroUnitario * q),
  };
}

export function somarEstoque(itens: { preco_custo: number; preco: number; estoque: number }[]) {
  return itens.reduce(
    (t, p) => {
      const l = lucroEstoque(p.preco_custo, p.preco, p.estoque);
      return { investimento: c(t.investimento + l.investimento), valorPotencial: c(t.valorPotencial + l.valorPotencial), lucroPotencial: c(t.lucroPotencial + l.lucroPotencial), unidades: t.unidades + Math.max(0, p.estoque) };
    },
    { investimento: 0, valorPotencial: 0, lucroPotencial: 0, unidades: 0 },
  );
}
