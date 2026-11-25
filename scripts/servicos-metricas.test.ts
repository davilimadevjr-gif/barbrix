import { describe, expect, it } from "vitest";
import { categoriasDe, metricasServicos, nomeCopia } from "../src/lib/servicos-metricas";

describe("serviços", () => {
  it("conta agendamentos dos últimos 30 dias, ignora cancelados, receita só de concluídos", () => {
    const m = metricasServicos([
      { servico_id: "a", status: "concluido", total: 50, data_hora: "2026-11-20T10:00" },
      { servico_id: "a", status: "pendente", total: 50, data_hora: "2026-11-24T10:00" },
      { servico_id: "a", status: "cancelado", total: 50, data_hora: "2026-11-21T10:00" },
      { servico_id: "a", status: "concluido", total: 50, data_hora: "2026-10-01T10:00" },
    ], "2026-11-25");
    expect(m["a"]).toEqual({ qtd: 2, receita: 50 });
  });
  it("categorias únicas sem vazias", () => {
    expect(categoriasDe([{ categoria: "Cabelo" }, { categoria: "" }, { categoria: "Barba" }, { categoria: "Cabelo" }])).toEqual(["Barba", "Cabelo"]);
  });
  it("nome de cópia não repete", () => {
    expect(nomeCopia("Corte", ["Corte (cópia)"])).toBe("Corte (cópia 2)");
  });
});
