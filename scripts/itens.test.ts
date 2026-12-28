import { describe, expect, it } from "vitest";
import { alternarServico, fazTodos, resumoPedido } from "../src/lib/itens";
import type { Servico } from "../src/lib/tipos";

const base = { barbearia_id: "l", categoria: "Cabelo" };
const servicos: Servico[] = [
  { ...base, id: "c", nome: "Corte", duracao: 30, preco: 50, margem_min: 10,
    variacoes: [{ id: "v", nome: "Longo", duracao: 60, preco: 80 }], adicionais: [{ id: "a", nome: "Sobrancelha", duracao: 15, preco: 20 }] },
  { ...base, id: "b", nome: "Barba", duracao: 30, preco: 35, margem_min: 5 },
];
const vinculos = [{ barbeiro_id: "ana", servico_id: "c", preco: 55 }, { barbeiro_id: "ana", servico_id: "b", preco: null }, { barbeiro_id: "bia", servico_id: "c", preco: null }];

describe("pedido com vários serviços", () => {
  it("soma como o banco: variação, adicional e a maior limpeza", () => {
    const r = resumoPedido([{ servico_id: "c", variacao_id: "v", adicionais: ["a"] }, { servico_id: "b", adicionais: [] }], servicos, vinculos, "ana");
    expect(r).toEqual({ nome: "Corte (Longo) + Sobrancelha + Barba", duracao: 105, margem: 10, preco: 135 });
  });
  it("usa o preço próprio do profissional quando não há variação", () => {
    expect(resumoPedido([{ servico_id: "c", adicionais: [] }], servicos, vinculos, "ana").preco).toBe(55);
  });
  it("exige que o profissional faça tudo e limita a cinco", () => {
    const itens = [{ servico_id: "c", adicionais: [] }, { servico_id: "b", adicionais: [] }];
    expect([fazTodos("ana", itens, vinculos), fazTodos("bia", itens, vinculos)]).toEqual([true, false]);
    const cinco = ["1", "2", "3", "4", "5"].reduce(alternarServico, []);
    expect(alternarServico(cinco, "6")).toHaveLength(5);
    expect(alternarServico(cinco, "3")).toHaveLength(4);
  });
});
