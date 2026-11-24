import { describe, expect, it } from "bun:test";
import { lucroEstoque, somarEstoque } from "../src/lib/produtos-lucro";

describe("lucro do estoque", () => {
  it("exemplo da pomada: custo 20, venda 35, 50 un.", () => {
    expect(lucroEstoque(20, 35, 50)).toEqual({ lucroUnitario: 15, margem: 42.9, investimento: 1000, valorPotencial: 1750, lucroPotencial: 750 });
  });
  it("estoque negativo conta como zero", () => {
    expect(lucroEstoque(20, 35, -3).lucroPotencial).toBe(0);
  });
  it("soma vários produtos", () => {
    expect(somarEstoque([{ preco_custo: 20, preco: 35, estoque: 50 }, { preco_custo: 10, preco: 15, estoque: 4 }]).lucroPotencial).toBe(770);
  });
});
