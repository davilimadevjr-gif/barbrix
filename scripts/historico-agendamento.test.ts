import { describe, expect, it } from "vitest";
import { descreverMudancas } from "../src/lib/historico-agendamento";

const base = { id: 1, autor: null, created_at: "2027-01-01T12:00:00Z" };

describe("descreverMudancas", () => {
  it("descreve criação e mudanças com nomes legíveis", () => {
    expect(descreverMudancas({ ...base, acao: "criado", mudancas: {} }, [], [], "America/Fortaleza")).toEqual(["Agendamento criado"]);
    const linhas = descreverMudancas(
      { ...base, acao: "alterado", mudancas: { status: ["pendente", "confirmado"], barbeiro_id: ["a", "b"] } },
      [],
      [{ id: "a", nome: "Ana" }, { id: "b", nome: "Bia" }],
      "America/Fortaleza",
    );
    expect(linhas).toContain("Status: pendente → confirmado");
    expect(linhas).toContain("Profissional: Ana → Bia");
  });
});
