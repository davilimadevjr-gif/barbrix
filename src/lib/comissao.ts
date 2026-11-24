/** Espelho do cálculo do banco (agendamentos_comissao): base = total cobrado − produto. */
export function calcularComissao(total: number, precoProduto: number, percentual: number) {
  const base = Math.max(total - precoProduto, 0);
  const comissao = Math.round(base * percentual) / 100;
  return { base, comissao, barbearia: Math.round((base - comissao) * 100) / 100 };
}
