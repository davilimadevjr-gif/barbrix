import { describe, it, expect } from "vitest";
import { modulosAtivos } from "../src/lib/modulos";
describe("módulos do menu", () => {
  it("barbearia mostra todos por padrão", () => expect(modulosAtivos("barbearia", null)).toHaveLength(6));
  it("escolha do estabelecimento vence o padrão", () => expect(modulosAtivos("barbearia", ["financeiro"])).toEqual(["financeiro"]));
  it("lista vazia esconde todos os opcionais", () => expect(modulosAtivos("barbearia", [])).toEqual([]));
});
