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

export const hojeISO = () => {
  const agora = new Date();
  const fuso = new Date(agora.getTime() - agora.getTimezoneOffset() * 60000);
  return fuso.toISOString().slice(0, 10);
};
