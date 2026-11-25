import { describe, expect, it } from "vitest";
import { grupoDia, rotuloContador, tempoRelativo } from "../src/lib/avisos";

describe("avisos", () => {
  it("contador mostra 9+ acima de 9", () => {
    expect(rotuloContador(9)).toBe("9");
    expect(rotuloContador(10)).toBe("9+");
  });
  it("tempo relativo", () => {
    const agora = new Date("2026-11-25T12:00:00Z").getTime();
    expect(tempoRelativo("2026-11-25T11:55:00Z", agora)).toBe("há 5 min");
    expect(tempoRelativo("2026-11-25T09:00:00Z", agora)).toBe("há 3 h");
    expect(tempoRelativo("2026-11-24T10:00:00Z", agora)).toBe("ontem");
  });
  it("agrupa por dia", () => {
    const agora = new Date(2026, 10, 25, 12);
    expect(grupoDia(new Date(2026, 10, 25, 8).toISOString(), agora)).toBe("Hoje");
    expect(grupoDia(new Date(2026, 10, 24, 8).toISOString(), agora)).toBe("Ontem");
    expect(grupoDia(new Date(2026, 10, 20, 8).toISOString(), agora)).toBe("Anteriores");
  });
});
