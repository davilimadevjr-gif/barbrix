import { describe, expect, it } from "vitest";
import { normalizarLink, normalizarRedes, temRedes } from "./redes";

describe("redes sociais", () => {
  it("@usuario vira URL do Instagram", () => expect(normalizarLink("instagram", "@navalha")).toBe("https://instagram.com/navalha"));
  it("telefone vira wa.me com 55", () => expect(normalizarLink("whatsapp", "(85) 99968-3515")).toBe("https://wa.me/5585999683515"));
  it("domínio ganha https", () => expect(normalizarLink("site", "navalha.com.br")).toBe("https://navalha.com.br"));
  it("recusa javascript:", () => expect(() => normalizarLink("site", "javascript:alert(1)")).toThrow());
  it("seção vazia não aparece", () => expect(temRedes(normalizarRedes({}).redes)).toBe(false));
});
