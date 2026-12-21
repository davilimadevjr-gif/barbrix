// Períodos e série do painel de comissões (funções puras, testadas em scripts/comissao.test.ts).
export type Atalho = "hoje" | "semana" | "mes" | "mes_passado" | "personalizado";
export const ATALHOS: { valor: Atalho; nome: string }[] = [
  { valor: "hoje", nome: "Hoje" },
  { valor: "semana", nome: "Esta semana" },
  { valor: "mes", nome: "Este mês" },
  { valor: "mes_passado", nome: "Mês passado" },
  { valor: "personalizado", nome: "Personalizado" },
];

const utc = (isoDia: string) => { const [a = 1970, m = 1, d = 1] = isoDia.split("-").map(Number); return new Date(Date.UTC(a, m - 1, d)); };
const iso = (d: Date) => d.toISOString().slice(0, 10);
const somar = (isoDia: string, dias: number) => iso(new Date(utc(isoDia).getTime() + dias * 864e5));

/** Início e fim (AAAA-MM-DD) do atalho, a partir do dia de hoje na barbearia. A semana começa na segunda. */
export function periodoDoAtalho(atalho: Exclude<Atalho, "personalizado">, hoje: string): { inicio: string; fim: string } {
  if (atalho === "hoje") return { inicio: hoje, fim: hoje };
  if (atalho === "semana") return { inicio: somar(hoje, -((utc(hoje).getUTCDay() + 6) % 7)), fim: hoje };
  if (atalho === "mes") return { inicio: `${hoje.slice(0, 8)}01`, fim: hoje };
  const fim = somar(`${hoje.slice(0, 8)}01`, -1);
  return { inicio: `${fim.slice(0, 8)}01`, fim };
}

export interface PontoSerie { dia: string; gerado: number; comissao: number; atendimentos: number }

/** Preenche os dias sem movimento; acima de 62 dias agrupa por semana (rótulo = segunda-feira). */
export function montarSerie(serie: PontoSerie[], inicio: string, fim: string): PontoSerie[] {
  const dias = Math.round((utc(fim).getTime() - utc(inicio).getTime()) / 864e5) + 1;
  const porSemana = dias > 62;
  const chave = (d: string) => (porSemana ? somar(d, -((utc(d).getUTCDay() + 6) % 7)) : d);
  const mapa = new Map<string, PontoSerie>();
  for (let i = 0; i < dias; i++) {
    const k = chave(somar(inicio, i));
    if (!mapa.has(k)) mapa.set(k, { dia: k, gerado: 0, comissao: 0, atendimentos: 0 });
  }
  for (const p of serie) {
    const alvo = mapa.get(chave(p.dia));
    if (!alvo) continue;
    alvo.gerado += Number(p.gerado); alvo.comissao += Number(p.comissao); alvo.atendimentos += Number(p.atendimentos);
  }
  return [...mapa.values()];
}
