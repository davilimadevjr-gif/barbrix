import { describe, expect, test } from "bun:test";
import { aberturaAtendente } from "../src/lib/whatsapp-textos";

const p = { nome: "Bia", barbearia: "Exclusive Studio" };

describe("abertura do atendente", () => {
  test("usa a saudação escrita no painel e avisa que é virtual", () => {
    const t = aberturaAtendente({ ...p, saudacao: "E aí! Aqui é a Bia." });
    expect(t).toStartWith("E aí! Aqui é a Bia.\n");
    expect(t).toContain("atendimento virtual");
  });
  test("não repete o aviso quando a saudação já diz que é virtual", () => {
    const t = aberturaAtendente({ ...p, saudacao: "Oi, sou a atendente virtual!" });
    expect(t.match(/virtual/gi)).toHaveLength(1);
  });
  test("vazia ou de fábrica vira uma com o nome do atendente e do estabelecimento", () => {
    for (const saudacao of ["", null, "Olá! Sou a atendente virtual da barbearia. Posso marcar seu horário?"]) {
      expect(aberturaAtendente({ ...p, saudacao })).toStartWith("Olá! Sou Bia, do atendimento virtual de Exclusive Studio.");
    }
  });
});
