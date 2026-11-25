/** Métricas de serviços calculadas a partir dos agendamentos já carregados. */
type Ag = { servico_id: string | null | undefined; status: string; total: number; data_hora: string };

export function metricasServicos(ags: Ag[], hojeISO: string, dias = 30) {
  const ini = new Date(hojeISO + "T00:00:00");
  ini.setDate(ini.getDate() - dias + 1);
  const desde = ini.toISOString().slice(0, 10);
  const m: Record<string, { qtd: number; receita: number }> = {};
  for (const a of ags) {
    if (!a.servico_id || a.status === "cancelado") continue;
    const d = a.data_hora.slice(0, 10);
    if (d < desde || d > hojeISO) continue;
    const x = (m[a.servico_id] ??= { qtd: 0, receita: 0 });
    x.qtd += 1;
    if (a.status === "concluido") x.receita += Number(a.total) || 0;
  }
  return m;
}

export function categoriasDe(servicos: { categoria: string }[]) {
  return [...new Set(servicos.map((s) => s.categoria.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
}

export function nomeCopia(nome: string, existentes: string[]) {
  let n = `${nome} (cópia)`, i = 2;
  while (existentes.includes(n)) n = `${nome} (cópia ${i++})`;
  return n;
}
