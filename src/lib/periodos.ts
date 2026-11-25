// Plano único Operah: mesmas funções, três formas de pagamento. Fonte única de preços exibidos e cobrados.
export type Periodo = "mensal" | "bimestral" | "anual";

export interface InfoPeriodo {
  id: Periodo;
  nome: string;
  lookup: string;
  /** Valor cobrado por ciclo, em reais. */
  total: number;
  meses: number;
  intervalo: "month" | "year";
  intervaloQtd: number;
  descontoPct: number;
}

export const PERIODOS: Record<Periodo, InfoPeriodo> = {
  mensal: { id: "mensal", nome: "Mensal", lookup: "operah_mensal_brl", total: 50, meses: 1, intervalo: "month", intervaloQtd: 1, descontoPct: 0 },
  bimestral: { id: "bimestral", nome: "Bimestral", lookup: "operah_bimestral_brl", total: 90, meses: 2, intervalo: "month", intervaloQtd: 2, descontoPct: 10 },
  anual: { id: "anual", nome: "Anual", lookup: "operah_anual_brl", total: 480, meses: 12, intervalo: "year", intervaloQtd: 1, descontoPct: 20 },
};

export const LISTA_PERIODOS: InfoPeriodo[] = [PERIODOS.mensal, PERIODOS.bimestral, PERIODOS.anual];

export const isPeriodo = (v: unknown): v is Periodo => v === "mensal" || v === "bimestral" || v === "anual";

export const porMes = (p: InfoPeriodo) => p.total / p.meses;
export const economia = (p: InfoPeriodo) => PERIODOS.mensal.total * p.meses - p.total;

/** Período de um preço do Stripe; preços antigos (Mensal/Pro) contam como mensal. */
export function periodoDoLookup(lookup: string | null | undefined): Periodo {
  const p = LISTA_PERIODOS.find((x) => x.lookup === lookup);
  return p?.id ?? "mensal";
}

export const FUNCOES_PLANO = [
  "Agenda ilimitada e página de agendamento",
  "Profissionais ilimitados",
  "Loja, pedidos e estoque",
  "Financeiro, relatórios e estatísticas",
  "Comissões automáticas",
  "Clientes, fidelidade e aniversariantes",
  "Cartões, pacotes e assinaturas",
  "Atendente IA no WhatsApp",
  "Várias unidades",
  "Suporte por WhatsApp",
];
