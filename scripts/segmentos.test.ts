import { describe, expect, it } from "vitest";
import { termos, LISTA_SEGMENTOS, CATEGORIAS, buscarSegmentos, nomeSegmento } from "../src/lib/segmentos";

describe("segmentos", () => {
  it("sem segmento continua barbearia", () => {
    expect(termos(undefined).profissionais).toBe("barbeiros");
    expect(termos("desconhecido").estabelecimento).toBe("barbearia");
  });
  it("ids antigos continuam válidos", () => {
    for (const id of ["barbearia", "salao", "estetica", "manicure", "sobrancelhas", "cilios", "massoterapia", "outros"])
      expect(termos(id).segmento).toBe(id);
  });
  it("clínica de estética usa procedimento e esteticistas", () => {
    expect(termos("estetica").atendimento).toBe("procedimento");
    expect(termos("estetica").profissionais).toBe("esteticistas");
  });
  it("oficina usa mecânicos; escola usa professores e alunos; pet shop usa tutores", () => {
    expect(termos("oficina").profissionais).toBe("mecânicos");
    expect(termos("idiomas").profissionais).toBe("professores");
    expect(termos("idiomas").clientes).toBe("alunos");
    expect(termos("pet_shop").clientes).toBe("tutores");
  });
  it("10 categorias e ids no formato aceito pelo banco, sem repetição", () => {
    expect(CATEGORIAS).toHaveLength(10);
    const ids = LISTA_SEGMENTOS.map((s) => s.segmento);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9_]{2,40}$/);
  });
  it("busca ignora acentos e 'Outro' usa o texto informado", () => {
    expect(buscarSegmentos("mecanica").some((s) => s.segmento === "oficina")).toBe(true);
    expect(nomeSegmento("outros", "Tatuagem")).toBe("Tatuagem");
  });
});
