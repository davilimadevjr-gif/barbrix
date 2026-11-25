import { describe, expect, it } from "vitest";
import { aniversarioValido, lerAniversarioMensagem } from "../src/lib/aniversario";

describe("aniversário", () => {
  it("aceita 29/02 e recusa 31/04", () => {
    expect(aniversarioValido(29, 2)).toBe(true);
    expect(aniversarioValido(31, 4)).toBe(false);
  });
  it("lê ANIVERSÁRIO 15/03 do WhatsApp", () => {
    expect(lerAniversarioMensagem("ANIVERSÁRIO 15/03")).toEqual({ dia: 15, mes: 3 });
    expect(lerAniversarioMensagem("aniversario 5-3")).toEqual({ dia: 5, mes: 3 });
    expect(lerAniversarioMensagem("aniversário 32/01")).toBe("invalido");
    expect(lerAniversarioMensagem("quero agendar")).toBeNull();
  });
});
