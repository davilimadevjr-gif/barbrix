import { describe, expect, it } from "vitest";
import { situacaoAgora } from "../src/lib/horario-funcionamento";
import type { Horario } from "../src/lib/tipos";

const turno = (dia: number, inicio: string, fim: string, ativo = true): Horario => ({ id: `${dia}${inicio}`, barbearia_id: "x", dia_semana: dia, inicio, fim, intervalo: 30, ativo });
const horarios = [turno(1, "09:00:00", "12:00:00"), turno(1, "14:00", "19:00"), turno(2, "09:00", "19:00")];
// 04/01/2027 é segunda-feira; Fortaleza é UTC-3.
const em = (iso: string) => situacaoAgora(horarios, "America/Fortaleza", new Date(iso));

describe("aberto agora", () => {
  it("usa o fuso do estabelecimento e respeita a pausa", () => {
    expect(em("2027-01-04T13:00:00Z")).toEqual({ aberto: true, texto: "Aberto agora · fecha às 12:00" });
    expect(em("2027-01-04T16:00:00Z")).toEqual({ aberto: false, texto: "Fechado · abre hoje às 14:00" });
    expect(em("2027-01-04T23:00:00Z")).toEqual({ aberto: false, texto: "Fechado · abre amanhã às 09:00" });
    expect(em("2027-01-05T23:00:00Z")).toEqual({ aberto: false, texto: "Fechado · abre segunda às 09:00" });
  });
  it("sem expediente ativo não afirma nada", () => {
    expect(situacaoAgora([turno(1, "09:00", "19:00", false)], "America/Fortaleza")).toBeNull();
  });
});
