const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dataCurta = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

/** "10% em Corte · ter e qua · 09:00–12:00 · até 31/01". */
export function descreverPromocao(p: {
  tipo: "percentual" | "valor"; valor: number; servicos: string[]; dias_semana: number[];
  hora_inicio: string | null; hora_fim: string | null; data_fim: string | null;
}) {
  const desconto = p.tipo === "percentual" ? `${Number(p.valor)}%` : brl(Number(p.valor));
  const partes = [`${desconto} ${p.servicos.length ? `em ${p.servicos.join(", ")}` : "em todos os serviços"}`];
  if (p.dias_semana.length) partes.push([...p.dias_semana].sort().map((d) => DIAS[d]).join(", "));
  if (p.hora_inicio || p.hora_fim) partes.push(`${p.hora_inicio?.slice(0, 5) ?? "abertura"}–${p.hora_fim?.slice(0, 5) ?? "fim do dia"}`);
  if (p.data_fim) partes.push(`até ${dataCurta(p.data_fim)}`);
  return partes.join(" · ");
}
