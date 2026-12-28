import { describe, expect, it } from "vitest";
import { descreverPromocao } from "../src/lib/promocoes";

describe("texto da promoção", () => {
  it("junta desconto, serviços, dias, horário e fim", () => {
    expect(descreverPromocao({ tipo: "percentual", valor: 10, servicos: ["Corte"], dias_semana: [3, 2], hora_inicio: "09:00:00", hora_fim: "12:00:00", data_fim: "2027-01-31" }))
      .toBe("10% em Corte · ter, qua · 09:00–12:00 · até 31/01");
    expect(descreverPromocao({ tipo: "valor", valor: 5, servicos: [], dias_semana: [], hora_inicio: null, hora_fim: null, data_fim: null }))
      .toMatch(/5,00 em todos os serviços$/);
  });
});
