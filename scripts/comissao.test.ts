import { describe, expect, it } from "vitest";
import { calcularComissao } from "../src/lib/comissao";

describe("comissão do barbeiro", () => {
  it("corte de R$40 com 50% dá R$20 ao barbeiro e R$20 à barbearia", () => {
    expect(calcularComissao(40, 0, 50)).toEqual({ base: 40, comissao: 20, barbearia: 20 });
  });
  it("produto vendido junto não entra na comissão do serviço", () => {
    expect(calcularComissao(70, 30, 40).comissao).toBe(16);
  });
  it("desconto: usa o valor efetivamente cobrado", () => {
    expect(calcularComissao(30, 0, 60).comissao).toBe(18);
  });
});
