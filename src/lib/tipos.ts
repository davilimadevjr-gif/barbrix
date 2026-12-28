// Tipos do domínio, espelhando as tabelas do banco. Sem dados fixos.

export type Plano = "mensal" | "pro" | "trial";

export interface Barbearia {
  id: string;
  nome: string;
  slug: string;
  logo: string;
  banner: string;
  cor_destaque: string;
  endereco: string;
  whatsapp: string;
  plano: Plano;
  fuso?: string;
  max_agendamentos_abertos?: number;
  passo_grade?: number;
  antecedencia_min?: number;
  antecedencia_max_dias?: number;
  prazo_cancelamento_min?: number;
  disponivel?: boolean;
  redes_sociais?: import("./redes").RedesSociais;
  fidelidade_ativa?: boolean;
  fidelidade_inicio?: string | null;
  fidelidade_meta?: number;
  fidelidade_recompensa?: string;
  fidelidade_mensagens?: boolean;
  google_place_id?: string | null;
  localizacao_endereco?: string | null;
  cartao_presente_publico?: boolean;
  aniversario_publico?: boolean;
  foto_cliente_publica?: boolean;
  cartao_presente_valores?: number[];
  segmento?: import("./segmentos").Segmento;
  segmento_outro?: string | null;
  descricao?: string;
  galeria?: string[];
  modulos?: string[] | null;
}

export interface Barbeiro {
  id: string;
  barbearia_id: string;
  nome: string;
  foto: string;
  especialidades: string[];
  avaliacao: number;
  ativo?: boolean;
  horarios: string;
  portfolio: string[];
}

export interface Servico {
  id: string;
  barbearia_id: string;
  nome: string;
  categoria: string;
  duracao: number;
  margem_min?: number;
  preco: number;
  descricao?: string;
  ativo?: boolean;
  online?: boolean;
  variacoes?: Variacao[];
  adicionais?: Adicional[];
  inclui?: string[];
}

export interface Variacao {
  id: string;
  nome: string;
  duracao: number;
  preco: number;
}

export type Adicional = Variacao;

export interface Produto {
  id: string;
  barbearia_id: string;
  nome: string;
  foto: string;
  descricao: string;
  preco: number;
  preco_custo?: number;
  barbeiro_responsavel_id?: string | null;
  estoque: number;
  comissao_barbeiro: number;
  servicos_relacionados: string[];
  categoria?: string;
  fotos?: string[];
  /** Só no painel: preço promocional e prazo. */
  preco_promocional?: number | null;
  promocao_inicio?: string | null;
  promocao_fim?: string | null;
  /** Só na página pública: preço sem promoção e selo calculado no banco. */
  preco_original?: number;
  mais_vendido?: boolean;
}

export type StatusAgendamento = "confirmado" | "pendente" | "concluido" | "cancelado" | "falta";

export interface Agendamento {
  resumo?: string;
  nota_interna?: string;
  id: string;
  barbearia_id: string;
  cliente: string;
  cliente_whatsapp?: string;
  barbeiro_id: string;
  servico_id: string;
  produto_id?: string;
  data_hora: string; // "YYYY-MM-DDTHH:mm" no fuso da barbearia
  inicio?: string | null;
  fim?: string | null;
  encaixe?: boolean;
  status: StatusAgendamento;
  total: number;
  lido: boolean;
  created_at?: string;
}

export interface Cliente {
  id: string;
  barbearia_id: string;
  nome: string;
  whatsapp: string;
  visitas: number;
  ultimo_corte: string;
  gasto_total: number;
  aniversario?: string | null;
  aniversario_origem?: string | null;
  optout?: boolean;
  consentimento_em?: string | null;
  foto?: string | null;
  observacoes?: string;
  tags?: string[];
  bloqueado_online?: boolean;
}

export interface Horario {
  id: string;
  barbearia_id: string;
  dia_semana: number; // 0 = domingo
  inicio: string; // "09:00"
  fim: string; // "18:00"
  intervalo: number; // minutos
  ativo: boolean;
}

export interface Bloqueio {
  id: string;
  barbearia_id: string;
  data: string; // "YYYY-MM-DD"
  hora: string | null; // null = dia inteiro
  motivo: string;
}

export interface BarbeiroHorario {
  id: string;
  barbearia_id: string;
  barbeiro_id: string;
  dia_semana: number;
  inicio: string; // "09:00:00"
  fim: string;
}

export interface Folga {
  id: string;
  barbearia_id: string;
  barbeiro_id: string | null; // null = barbearia inteira
  inicio: string; // ISO
  fim: string;
  motivo: string;
}

export interface BarbeiroServico {
  barbearia_id?: string;
  barbeiro_id: string;
  servico_id: string;
  preco: number | null;
}

/** Resposta padrão das funções de agenda do banco. */
export interface RespostaAgenda {
  ok: boolean;
  codigo?: string;
  erro?: string;
  id?: string;
  barbeiro_id?: string;
  total?: number;
  inicio?: string;
  token?: string;
}

export const DIAS_SEMANA = [
  "Domingo",
  "Segunda",
  "Terça",
  "Quarta",
  "Quinta",
  "Sexta",
  "Sábado",
] as const;

export const brl = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const dataBR = (iso: string) => {
  const [a, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
};

export const FUSO_PADRAO = "America/Fortaleza";

/** Data (YYYY-MM-DD) e minutos do dia "agora" no fuso da barbearia, não do aparelho. */
export function agoraNoFuso(fuso = FUSO_PADRAO, agora = new Date()) {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: fuso,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(agora);
  const v = (t: string) => partes.find((p) => p.type === t)?.value ?? "00";
  return {
    dataISO: `${v("year")}-${v("month")}-${v("day")}`,
    minutos: Number(v("hour")) * 60 + Number(v("minute")),
  };
}

export const hojeISO = (fuso = FUSO_PADRAO) => agoraNoFuso(fuso).dataISO;

export const somarDias = (dataISO: string, n: number) => {
  const [a, m, d] = dataISO.split("-").map(Number);
  return new Date(Date.UTC(a!, (m ?? 1) - 1, (d ?? 1) + n)).toISOString().slice(0, 10);
};

export const FUSOS_BR = [
  "America/Fortaleza",
  "America/Sao_Paulo",
  "America/Recife",
  "America/Bahia",
  "America/Belem",
  "America/Manaus",
  "America/Cuiaba",
  "America/Porto_Velho",
  "America/Boa_Vista",
  "America/Rio_Branco",
  "America/Noronha",
] as const;

export function diaDaSemana(dataISO: string) {
  const [a, m, d] = dataISO.split("-").map(Number);
  return new Date(Date.UTC(a!, (m ?? 1) - 1, d ?? 1)).getUTCDay();
}

/** Lista de datas (YYYY-MM-DD) a partir de uma data inicial. Só calendário, sem regra de agenda. */
export const diasAPartirDe = (inicioISO: string, quantidade: number) =>
  Array.from({ length: Math.max(0, quantidade) }, (_, i) => somarDias(inicioISO, i));

/** "YYYY-MM-DDTHH:MM" de um instante, no fuso da barbearia. */
export function isoParaLocal(iso: string, fuso = FUSO_PADRAO) {
  const { dataISO, minutos } = agoraNoFuso(fuso, new Date(iso));
  return `${dataISO}T${String(Math.floor(minutos / 60)).padStart(2, "0")}:${String(minutos % 60).padStart(2, "0")}`;
}

/** Converte hora local da barbearia ("YYYY-MM-DDTHH:MM") para instante ISO. */
export function localParaISO(local: string, fuso = FUSO_PADRAO) {
  const [d = "", h = "00:00"] = local.split("T");
  const [a, m, dd] = d.split("-").map(Number);
  const [hh, mm] = h.split(":").map(Number);
  const alvo = Date.UTC(a!, (m ?? 1) - 1, dd ?? 1, hh ?? 0, mm ?? 0);
  let t = alvo;
  for (let i = 0; i < 2; i++) {
    const [ld = "", lh = "00:00"] = isoParaLocal(new Date(t).toISOString(), fuso).split("T");
    const [la, lm, ldd] = ld.split("-").map(Number);
    const [lhh, lmm] = lh.split(":").map(Number);
    t += alvo - Date.UTC(la!, (lm ?? 1) - 1, ldd ?? 1, lhh ?? 0, lmm ?? 0);
  }
  return new Date(t).toISOString();
}

export const prazoTexto = (min = 120) =>
  min % 60 === 0 ? `${min / 60} h` : `${min} min`;
