import { describe, expect, it } from "vitest";
import { dividirPausa, formatarDuracao, MODELOS, minutosDia, pausaSugerida, sobrepoe } from "../src/lib/expediente";

describe("expediente", () => {
  it("soma horas do dia descontando a pausa", () => {
    expect(minutosDia([{ inicio: "09:00", fim: "12:00" }, { inicio: "13:00", fim: "18:00" }])).toBe(480);
    expect(formatarDuracao(510)).toBe("8h30");
  });
  it("divide 09–18 com almoço 12–13", () => {
    expect(dividirPausa({ inicio: "09:00:00", fim: "18:00:00" }, { inicio: "12:00", fim: "13:00" })).toEqual([
      { inicio: "09:00", fim: "12:00" }, { inicio: "13:00", fim: "18:00" },
    ]);
    expect(dividirPausa({ inicio: "09:00", fim: "11:00" }, { inicio: "12:00", fim: "13:00" })).toBeNull();
  });
  it("sugere pausa dentro do intervalo", () => {
    expect(pausaSugerida({ inicio: "09:00", fim: "18:00" })).toEqual({ inicio: "13:00", fim: "14:00" });
    expect(pausaSugerida({ inicio: "09:00", fim: "11:00" })).toBeNull();
  });
  it("detecta sobreposição", () => {
    expect(sobrepoe([{ inicio: "09:00", fim: "12:00" }], { inicio: "11:00", fim: "13:00" })).toBe(true);
    expect(sobrepoe([{ inicio: "09:00", fim: "12:00" }], { inicio: "12:00", fim: "13:00" })).toBe(false);
  });
  it("modelo comercial tem 40h semanais", () => {
    const s = MODELOS[0]!.semana;
    expect(Object.values(s).reduce((t, d) => t + minutosDia(d), 0)).toBe(40 * 60);
  });
});
