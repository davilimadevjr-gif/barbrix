import { describe, expect, it } from "vitest";
import { calendario } from "../src/lib/ics";

describe("calendário assinável", () => {
  it("escreve eventos em UTC e escapa o texto", () => {
    const s = calendario("Loja; A", [{ id: "1", inicio: "2027-01-02T10:00:00-03:00", fim: "2027-01-02T10:30:00-03:00", status: "pendente", cliente: "Ana\nx", servico: "Corte, barba", profissional: null }]);
    expect(s).toContain("DTSTART:20270102T130000Z");
    expect(s).toContain("SUMMARY:Corte\\, barba — Ana\\nx");
    expect(s).toContain("X-WR-CALNAME:Loja\\; A");
    expect(s).toContain("STATUS:TENTATIVE");
    expect(s.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });
});
