import { describe, expect, it } from "vitest";
import { termos, LISTA_SEGMENTOS } from "../src/lib/segmentos";

describe("segmentos", () => {
  it("sem segmento continua barbearia", () => {
    expect(termos(undefined).profissionais).toBe("barbeiros");
    expect(termos("desconhecido").estabelecimento).toBe("barbearia");
  });
  it("clínica de estética usa procedimento", () => {
    expect(termos("estetica").atendimento).toBe("procedimento");
  });
  it("oferece os 8 segmentos pedidos", () => {
    expect(LISTA_SEGMENTOS).toHaveLength(8);
  });
});
