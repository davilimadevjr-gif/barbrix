// Plano único Marrqá: mesmas funções, três formas de pagamento. Fonte única de preços exibidos e cobrados.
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
  mensal: { id: "mensal", nome: "Mensal", lookup: "operah_mensal_brl_v3", total: 99.90, meses: 1, intervalo: "month", intervaloQtd: 1, descontoPct: 0 },
  // Legado: não é mais vendido; só exibe assinantes antigos.
  bimestral: { id: "bimestral", nome: "Bimestral", lookup: "operah_bimestral_brl", total: 90, meses: 2, intervalo: "month", intervaloQtd: 2, descontoPct: 10 },
  anual: { id: "anual", nome: "Anual", lookup: "operah_anual_brl_v4", total: 959, meses: 12, intervalo: "year", intervaloQtd: 1, descontoPct: 20 },
};

/** Períodos à venda. */
export const LISTA_PERIODOS: InfoPeriodo[] = [PERIODOS.mensal, PERIODOS.anual];

/** Períodos aceitos em novo checkout. */
export const isPeriodo = (v: unknown): v is Periodo => v === "mensal" || v === "anual";

/** Preços antigos que continuam valendo para quem já assina. */
const LOOKUPS_ANTIGOS: Record<string, Periodo> = {
  operah_mensal_brl: "mensal",
  operah_mensal_brl_v2: "mensal",
  operah_bimestral_brl: "bimestral",
  operah_anual_brl: "anual",
  operah_anual_brl_v2: "anual",
  operah_anual_brl_v3: "anual",
};

export const porMes = (p: InfoPeriodo) => p.total / p.meses;
export const economia = (p: InfoPeriodo) => PERIODOS.mensal.total * p.meses - p.total;

/** Período de um preço do Stripe; preços antigos (Mensal/Pro) contam como mensal. */
export function periodoDoLookup(lookup: string | null | undefined): Periodo {
  const p = LISTA_PERIODOS.find((x) => x.lookup === lookup);
  return p?.id ?? (lookup ? LOOKUPS_ANTIGOS[lookup] : undefined) ?? "mensal";
}

export const GRUPOS_FUNCOES: { titulo: string; itens: string[] }[] = [
  { titulo: "Agenda e atendimento", itens: ["Agenda ilimitada", "Página de agendamento com sua marca", "Lembretes automáticos", "Profissionais ilimitados"] },
  { titulo: "Vendas", itens: ["Loja, pedidos e estoque", "Cartões, pacotes e assinaturas para clientes"] },
  { titulo: "Clientes", itens: ["Cadastro e histórico", "Fidelidade com pontos e resgates", "Aniversariantes"] },
  { titulo: "Gestão", itens: ["Financeiro e relatórios", "Comissões automáticas", "Várias unidades"] },
  { titulo: "WhatsApp e IA", itens: ["Atendente IA no WhatsApp", "Mensagens automáticas"] },
  { titulo: "Suporte", itens: ["Atendimento por WhatsApp"] },
];

export const FUNCOES_PLANO = GRUPOS_FUNCOES.flatMap((g) => g.itens);

/** Destaques mostrados dentro dos cartões. As funções são as mesmas nos dois planos. */
export const DESTAQUES_PLANO = [
  "Agenda online 24h com o seu link",
  "Loja vitrine e pedidos",
  "Clientes, fidelidade e financeiro",
  "Profissionais ilimitados",
];

/**
 * Bônus exclusivos do anual. Preencha só com o que você vai realmente entregar; aparecem na
 * seção antes dos preços e no cartão anual.
 * Ex.: { nome: "Configuração inicial", beneficio: "Montamos a sua agenda junto com você." }
 */
export const BONUS_ANUAL: { nome: string; beneficio: string }[] = [];
