// Espelha o cálculo de public._resolver_itens só para exibir; quem vale é o banco.
import type { BarbeiroServico, Servico } from "./tipos";

export interface ItemPedido {
  servico_id: string;
  variacao_id?: string | null;
  adicionais: string[];
}

export function resumoPedido(itens: ItemPedido[], servicos: Servico[], vinculos: BarbeiroServico[], barbeiroId: string | null) {
  const nomes: string[] = [];
  let duracao = 0;
  let preco = 0;
  let margem = 0;
  for (const item of itens) {
    const s = servicos.find((x) => x.id === item.servico_id);
    if (!s) continue;
    const v = s.variacoes?.find((x) => x.id === item.variacao_id);
    const proprio = vinculos.find((x) => x.servico_id === s.id && x.barbeiro_id === barbeiroId)?.preco;
    nomes.push(v ? `${s.nome} (${v.nome})` : s.nome);
    duracao += Number(v?.duracao ?? s.duracao);
    preco += Number(v?.preco ?? proprio ?? s.preco);
    margem = Math.max(margem, Number(s.margem_min ?? 0));
    for (const a of s.adicionais ?? []) {
      if (!item.adicionais.includes(a.id)) continue;
      nomes.push(a.nome);
      duracao += Number(a.duracao);
      preco += Number(a.preco);
    }
  }
  return { nome: nomes.join(" + "), duracao, margem, preco };
}

/** O profissional precisa fazer todos os serviços escolhidos. */
export function fazTodos(barbeiroId: string, itens: ItemPedido[], vinculos: BarbeiroServico[]) {
  return itens.every((i) => vinculos.some((v) => v.barbeiro_id === barbeiroId && v.servico_id === i.servico_id));
}

export const MAXIMO_SERVICOS = 5;

export function alternarServico(itens: ItemPedido[], servicoId: string): ItemPedido[] {
  if (itens.some((i) => i.servico_id === servicoId)) return itens.filter((i) => i.servico_id !== servicoId);
  if (itens.length >= MAXIMO_SERVICOS) return itens;
  return [...itens, { servico_id: servicoId, variacao_id: null, adicionais: [] }];
}
