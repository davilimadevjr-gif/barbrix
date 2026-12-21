import { describe, expect, it } from "vitest";
import { calcularComissao } from "../src/lib/comissao";

describe("comissão do barbeiro", () => {
  it("corte de R$40 com 50% dá R$20 ao barbeiro e R$20 à barbearia", () => {
    expect(calcularComissao(40, 0, 50)).toEqual({ base: 40, comissao: 20, barbearia: 20 });
  });
  it("produto vendido junto não entra na comissão do serviço", () => {
    expect(calcularComissao(70, 30, 40).comissao).toBe(16);
  });
  it("desconto: usa o valor efetivamente cobrado", () => {
    expect(calcularComissao(30, 0, 60).comissao).toBe(18);
  });
});

import { montarSerie, periodoDoAtalho } from "../src/lib/comissoes-periodo";
import { proximoLembrete, resumoLembrete } from "../src/lib/lembretes-programados";

describe("períodos do painel de comissões", () => {
  it("hoje, semana (começa na segunda), mês e mês passado", () => {
    // 2026-12-23 é quarta-feira
    expect(periodoDoAtalho("hoje", "2026-12-23")).toEqual({ inicio: "2026-12-23", fim: "2026-12-23" });
    expect(periodoDoAtalho("semana", "2026-12-23")).toEqual({ inicio: "2026-12-21", fim: "2026-12-23" });
    expect(periodoDoAtalho("semana", "2026-12-27")).toEqual({ inicio: "2026-12-21", fim: "2026-12-27" });
    expect(periodoDoAtalho("mes", "2026-12-23")).toEqual({ inicio: "2026-12-01", fim: "2026-12-23" });
    expect(periodoDoAtalho("mes_passado", "2027-01-10")).toEqual({ inicio: "2026-12-01", fim: "2026-12-31" });
  });
  it("série preenche dias vazios e agrupa por semana em períodos longos", () => {
    const s = montarSerie([{ dia: "2026-12-02", gerado: 40, comissao: 20, atendimentos: 1 }], "2026-12-01", "2026-12-03");
    expect(s.map((p) => p.comissao)).toEqual([0, 20, 0]);
    const longa = montarSerie([{ dia: "2026-10-06", gerado: 40, comissao: 20, atendimentos: 1 }, { dia: "2026-10-08", gerado: 60, comissao: 30, atendimentos: 1 }], "2026-10-01", "2026-12-31");
    expect(longa.find((p) => p.dia === "2026-10-05")).toMatchObject({ gerado: 100, comissao: 50, atendimentos: 2 });
    expect(longa.reduce((t, p) => t + p.comissao, 0)).toBe(50);
  });
});

describe("lembretes programados: próxima data", () => {
  // 2026-12-21 é segunda-feira
  it("semanal: no mesmo dia se o horário ainda não passou, senão na semana seguinte", () => {
    expect(proximoLembrete("semanal", 1, null, "10:00", "2026-12-21 09:55")).toBe("2026-12-21 10:00");
    expect(proximoLembrete("semanal", 1, null, "10:00", "2026-12-21 10:00")).toBe("2026-12-28 10:00");
    expect(proximoLembrete("quinzenal", 5, null, "09:30", "2026-12-21 12:00")).toBe("2026-12-25 09:30");
  });
  it("mensal: dia 31 cai no último dia dos meses curtos e vira o ano", () => {
    expect(proximoLembrete("mensal", null, 31, "10:00", "2027-02-01 08:00")).toBe("2027-02-28 10:00");
    expect(proximoLembrete("mensal", null, 5, "10:00", "2026-12-21 09:00")).toBe("2027-01-05 10:00");
  });
  it("resumo em português", () => {
    expect(resumoLembrete({ frequencia: "mensal", dia_semana: null, dia_mes: 5, hora: "10:00:00" })).toBe("Todo dia 5 às 10:00");
    expect(resumoLembrete({ frequencia: "quinzenal", dia_semana: 5, dia_mes: null, hora: "09:30:00" })).toBe("A cada 15 dias, sexta às 09:30");
  });
});
