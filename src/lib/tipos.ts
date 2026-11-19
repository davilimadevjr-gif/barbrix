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
}

export interface Barbeiro {
  id: string;
  barbearia_id: string;
  nome: string;
  foto: string;
  especialidades: string[];
  avaliacao: number;
  horarios: string;
  portfolio: string[];
}

export interface Servico {
  id: string;
  barbearia_id: string;
  nome: string;
  categoria: string;
  duracao: number;
  preco: number;
}

export interface Produto {
  id: string;
  barbearia_id: string;
  nome: string;
  foto: string;
  descricao: string;
  preco: number;
  estoque: number;
  comissao_barbeiro: number;
  servicos_relacionados: string[];
}

export type StatusAgendamento = "confirmado" | "pendente" | "concluido" | "cancelado";

export interface Agendamento {
  id: string;
  barbearia_id: string;
  cliente: string;
  cliente_whatsapp?: string;
  barbeiro_id: string;
  servico_id: string;
  produto_id?: string;
  data_hora: string; // "YYYY-MM-DDTHH:mm"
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
