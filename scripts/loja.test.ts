import { describe, expect, it } from "vitest";
import { camposEtapa, etapaAtual, proximaEtapa } from "../src/lib/loja";

describe("etapas do pedido da loja", () => {
  it("segue Novo → Separado → Pronto → Entregue", () => {
    expect(proximaEtapa("novo")).toBe("separado");
    expect(proximaEtapa("separado")).toBe("pronto");
    expect(proximaEtapa("pronto")).toBe("entregue");
    expect(proximaEtapa("entregue")).toBeNull();
  });
  it("só entregue vira venda no Financeiro", () => {
    expect(camposEtapa("pronto").status).toBe("pendente");
    expect(camposEtapa("entregue").status).toBe("entregue");
  });
  it("cancelado grava status cancelado (o banco devolve o estoque)", () => {
    expect(camposEtapa("cancelado")).toEqual({ status: "cancelado", etapa: null });
    expect(etapaAtual({ status: "cancelado", etapa: "novo" })).toBe("cancelado");
  });
});

import { descontoPercentual, filtrarProdutos, ordenarProdutos, textoFimPromocao } from "../src/lib/loja";
const base = [
  { nome: "Pomada Matte", descricao: "fixação forte", categoria: "Cabelo", preco: 40, preco_original: 50, mais_vendido: false },
  { nome: "Óleo de barba", descricao: "hidratação", categoria: "Barba", preco: 30, preco_original: 30, mais_vendido: true },
];
describe("vitrine da loja", () => {
  it("busca ignora acento e filtra por categoria", () => {
    expect(filtrarProdutos(base, "oleo", "").map((p) => p.nome)).toEqual(["Óleo de barba"]);
    expect(filtrarProdutos(base, "", "Cabelo").length).toBe(1);
  });
  it("de R$50 por R$40 é 20% de desconto", () => {
    expect(descontoPercentual(base[0]!)).toBe(20);
    expect(descontoPercentual(base[1]!)).toBe(0);
  });
  it("ordena mais vendidos e menor preço", () => {
    expect(ordenarProdutos(base, "mais_vendidos")[0]!.nome).toBe("Óleo de barba");
    expect(ordenarProdutos(base, "menor_preco")[0]!.preco).toBe(30);
  });
  it("promoção vencida não mostra prazo", () => {
    const agora = new Date("2026-11-25T12:00:00Z");
    expect(textoFimPromocao("2026-11-24T12:00:00Z", agora)).toBe("");
    expect(textoFimPromocao("2026-11-27T12:00:00Z", agora)).toBe("termina em 2 dias");
  });
});
