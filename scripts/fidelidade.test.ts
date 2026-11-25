import { describe, expect, it } from "vitest";
import { parametrosModelo, pedeSaldo, progresso, respostaSaldo } from "../src/lib/fidelidade";
import { MODELOS_WA } from "../src/lib/whatsapp-modelos";

describe("fidelidade", () => {
  it("10 pontos = 1 troca; com 8 faltam 2", () => {
    expect(progresso(10, 10)).toMatchObject({ trocas: 1, faltam: 0 });
    expect(progresso(8, 10)).toMatchObject({ trocas: 0, faltam: 2 });
  });
  it("cada modelo recebe exatamente o número de variáveis do texto", () => {
    for (const tipo of ["fid_aniversario", "fid_pontos", "fid_faltam"] as const) {
      const nome = { fid_aniversario: "operah_fid_aniversario", fid_pontos: "operah_fid_pontos", fid_faltam: "operah_fid_faltam" }[tipo];
      const m = MODELOS_WA.find((x) => x.nome === nome)!;
      const vars = m.corpo.match(/\{\{\d+\}\}/g)!.length;
      const p = parametrosModelo({ tipo, nome: "Ana Souza", profissional: "Carlos", barbearia: "Loja", saldo: 8, faltam: 2, recompensa: "1 serviço grátis" });
      expect(p.length).toBe(vars);
      expect(m.exemplos.length).toBe(vars);
      expect(p[0]).toBe("Ana");
      expect(p).toContain("Carlos");
    }
  });
  it("MEUS PONTOS pede saldo; frase comum não", () => {
    expect(pedeSaldo("Meus pontos")).toBe(true);
    expect(pedeSaldo("quero agendar")).toBe(false);
  });
  it("resposta do saldo mostra quanto falta ou que já pode trocar", () => {
    expect(respostaSaldo({ ativa: true, nome: "Ana", saldo: 8, meta: 10, recompensa: "1 serviço grátis" })).toContain("Faltam 2");
    expect(respostaSaldo({ ativa: true, nome: "Ana", saldo: 10, meta: 10, recompensa: "1 serviço grátis" })).toContain("já pode trocar");
    expect(respostaSaldo({ ativa: true, nome: null, saldo: 0 })).not.toMatch(/\d+ pontos/);
  });
});
