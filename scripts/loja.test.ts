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
