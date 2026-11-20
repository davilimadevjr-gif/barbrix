import { describe, expect, test } from "bun:test";
import { despesasPorCategoria, serieComparativa, variacaoFinanceira } from "../src/lib/financeiro-dashboard";

describe("Indicadores do dashboard financeiro", () => {
  test("compara dias equivalentes sem alterar datas ou somar o período anterior", () => {
    const resultado = serieComparativa(
      [{ dia: "2026-11-19", servicos: 150, loja: 90, atendimentos: 3 }, { dia: "2026-11-20", servicos: 0, loja: 0, atendimentos: 0 }],
      [{ dia: "2026-11-17", servicos: 100, loja: 20, atendimentos: 2 }],
    );
    expect(resultado[0]).toMatchObject({ dia: "2026-11-19", total: 240, anterior: 120 });
    expect(resultado[1]).toMatchObject({ total: 0, anterior: null });
  });
  test("não inventa crescimento percentual sem base anterior", () => {
    expect(variacaoFinanceira(240, 0)).toBeNull();
    expect(variacaoFinanceira(0, 0)).toBe(0);
    expect(variacaoFinanceira(240, 120)).toBe(100);
    expect(variacaoFinanceira(-20, -40)).toBe(50);
  });
  test("categorias de despesas reconciliam com os valores registrados", () => {
    expect(despesasPorCategoria([{ categoria: "Contas", valor: 30 }, { categoria: "Contas", valor: "10" }, { categoria: "Aluguel", valor: 100 }])).toEqual([{ nome: "Aluguel", valor: 100 }, { nome: "Contas", valor: 40 }]);
    expect(despesasPorCategoria([])).toEqual([]);
  });
});