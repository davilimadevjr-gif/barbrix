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

import { proximoAniversario } from "../src/lib/aniversario";
describe("próximo aniversário", () => {
  it("hoje conta 0 dias", () => expect(proximoAniversario("2000-11-25", "2026-11-25")?.dias).toBe(0));
  it("já passou vai para o ano seguinte", () => expect(proximoAniversario("2000-01-02", "2026-12-31")).toMatchObject({ dias: 2, data: "2027-01-02" }));
  it("29/02 em ano comum cai em 28/02", () => expect(proximoAniversario("2000-02-29", "2026-11-25")?.data).toBe("2027-02-28"));
  it("29/02 em ano bissexto mantém", () => expect(proximoAniversario("2000-02-29", "2027-11-25")?.data).toBe("2028-02-29"));
  it("sem data retorna nulo", () => expect(proximoAniversario(null, "2026-11-25")).toBeNull());
});
