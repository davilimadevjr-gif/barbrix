// Mocks estruturados no formato das futuras tabelas do Supabase (Fase 2).

export type Plano = "mensal" | "pro" | "trial";

export interface Barbearia {
  id: string;
  nome: string;
  slug: string;
  logo: string;
  banner: string;
  cor_destaque: string; // oklch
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
  duracao: number; // minutos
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
  comissao_barbeiro: number; // %
  servicos_relacionados: string[];
}

export type StatusAgendamento = "confirmado" | "pendente" | "concluido" | "cancelado";

export interface Agendamento {
  id: string;
  barbearia_id: string;
  cliente: string;
  barbeiro_id: string;
  servico_id: string;
  produto_id?: string;
  data_hora: string;
  status: StatusAgendamento;
  total: number;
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

const FOTOS = [
  "https://images.unsplash.com/photo-1503951914875-452162b0f3f1?w=400&q=80",
  "https://images.unsplash.com/photo-1519345182560-3f2917c472ef?w=400&q=80",
  "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=400&q=80",
  "https://images.unsplash.com/photo-1521119989659-a83eee488004?w=400&q=80",
];

export const barbearias: Barbearia[] = [
  {
    id: "brb_1",
    nome: "Navalha & Co.",
    slug: "navalha-co",
    logo: "NC",
    banner:
      "https://images.unsplash.com/photo-1585747860715-2ba37e788b70?w=1600&q=80",
    cor_destaque: "oklch(0.74 0.17 55)",
    endereco: "Rua das Palmeiras, 220 — Fortaleza/CE",
    whatsapp: "(85) 99999-1010",
    plano: "mensal",
  },
  {
    id: "brb_2",
    nome: "Studio Barba Real",
    slug: "barba-real",
    logo: "BR",
    banner:
      "https://images.unsplash.com/photo-1622286342621-4bd786c2447c?w=1600&q=80",
    cor_destaque: "oklch(0.66 0.15 250)",
    endereco: "Av. Beira Mar, 1500 — Fortaleza/CE",
    whatsapp: "(85) 98888-2020",
    plano: "pro",
  },
];

export const barbeiros: Barbeiro[] = [
  {
    id: "brb_1_b1",
    barbearia_id: "brb_1",
    nome: "Rafa Mendes",
    foto: FOTOS[0],
    especialidades: ["Degradê", "Navalhado"],
    avaliacao: 4.9,
    horarios: "Seg a Sáb · 09h–19h",
    portfolio: [FOTOS[1], FOTOS[2]],
  },
  {
    id: "brb_1_b2",
    barbearia_id: "brb_1",
    nome: "Léo Costa",
    foto: FOTOS[1],
    especialidades: ["Barba", "Toalha quente"],
    avaliacao: 4.8,
    horarios: "Ter a Sáb · 10h–20h",
    portfolio: [FOTOS[3], FOTOS[0]],
  },
  {
    id: "brb_1_b3",
    barbearia_id: "brb_1",
    nome: "Duda Alves",
    foto: FOTOS[2],
    especialidades: ["Corte social", "Infantil"],
    avaliacao: 5.0,
    horarios: "Seg a Sex · 08h–17h",
    portfolio: [FOTOS[2], FOTOS[1]],
  },
  {
    id: "brb_2_b1",
    barbearia_id: "brb_2",
    nome: "Caio Real",
    foto: FOTOS[3],
    especialidades: ["Barboterapia"],
    avaliacao: 4.7,
    horarios: "Seg a Sáb · 09h–18h",
    portfolio: [FOTOS[0], FOTOS[3]],
  },
];

export const servicos: Servico[] = [
  { id: "srv_1", barbearia_id: "brb_1", nome: "Corte masculino", categoria: "Cabelo", duracao: 40, preco: 55 },
  { id: "srv_2", barbearia_id: "brb_1", nome: "Barba completa", categoria: "Barba", duracao: 30, preco: 40 },
  { id: "srv_3", barbearia_id: "brb_1", nome: "Corte + Barba", categoria: "Combo", duracao: 65, preco: 85 },
  { id: "srv_4", barbearia_id: "brb_1", nome: "Platinado", categoria: "Química", duracao: 120, preco: 190 },
  { id: "srv_5", barbearia_id: "brb_2", nome: "Corte premium", categoria: "Cabelo", duracao: 50, preco: 75 },
];

export const produtos: Produto[] = [
  {
    id: "prd_1",
    barbearia_id: "brb_1",
    nome: "Pomada Modeladora Matte",
    foto: "https://images.unsplash.com/photo-1585232004423-244e0e6904e3?w=600&q=80",
    descricao: "Fixação forte, efeito seco. A que o Rafa usa no degradê.",
    preco: 49,
    estoque: 24,
    comissao_barbeiro: 10,
    servicos_relacionados: ["srv_1", "srv_3"],
  },
  {
    id: "prd_2",
    barbearia_id: "brb_1",
    nome: "Óleo para Barba 30ml",
    foto: "https://images.unsplash.com/photo-1621607512214-68297480165e?w=600&q=80",
    descricao: "Hidrata e alinha os fios. Cheiro amadeirado.",
    preco: 39,
    estoque: 12,
    comissao_barbeiro: 12,
    servicos_relacionados: ["srv_2", "srv_3"],
  },
  {
    id: "prd_3",
    barbearia_id: "brb_1",
    nome: "Shampoo Anticaspa Pro",
    foto: "https://images.unsplash.com/photo-1600857544200-b2f666a9a2ec?w=600&q=80",
    descricao: "Limpeza profunda sem ressecar o couro cabeludo.",
    preco: 45,
    estoque: 8,
    comissao_barbeiro: 8,
    servicos_relacionados: ["srv_1", "srv_4"],
  },
  {
    id: "prd_4",
    barbearia_id: "brb_1",
    nome: "Kit Máquina + Pente",
    foto: "https://images.unsplash.com/photo-1596728325488-58c87691e9af?w=600&q=80",
    descricao: "Para manter o corte entre as visitas.",
    preco: 219,
    estoque: 3,
    comissao_barbeiro: 6,
    servicos_relacionados: ["srv_1"],
  },
];

export const agendamentos: Agendamento[] = [
  { id: "agd_1", barbearia_id: "brb_1", cliente: "João Pedro", barbeiro_id: "brb_1_b1", servico_id: "srv_1", produto_id: "prd_1", data_hora: "2026-08-12T09:00", status: "confirmado", total: 104 },
  { id: "agd_2", barbearia_id: "brb_1", cliente: "Marcos Vinícius", barbeiro_id: "brb_1_b2", servico_id: "srv_2", data_hora: "2026-08-12T10:00", status: "confirmado", total: 40 },
  { id: "agd_3", barbearia_id: "brb_1", cliente: "Felipe Souza", barbeiro_id: "brb_1_b1", servico_id: "srv_3", data_hora: "2026-08-12T11:30", status: "pendente", total: 85 },
  { id: "agd_4", barbearia_id: "brb_1", cliente: "Ricardo Lima", barbeiro_id: "brb_1_b3", servico_id: "srv_1", data_hora: "2026-08-12T14:00", status: "concluido", total: 55 },
  { id: "agd_5", barbearia_id: "brb_1", cliente: "Bruno Tavares", barbeiro_id: "brb_1_b2", servico_id: "srv_3", produto_id: "prd_2", data_hora: "2026-08-12T16:00", status: "confirmado", total: 124 },
  { id: "agd_6", barbearia_id: "brb_1", cliente: "Igor Nunes", barbeiro_id: "brb_1_b3", servico_id: "srv_4", data_hora: "2026-08-12T17:30", status: "cancelado", total: 190 },
];

export const clientes: Cliente[] = [
  { id: "cli_1", barbearia_id: "brb_1", nome: "João Pedro", whatsapp: "(85) 99123-4567", visitas: 8, ultimo_corte: "12/08/2026", gasto_total: 620 },
  { id: "cli_2", barbearia_id: "brb_1", nome: "Marcos Vinícius", whatsapp: "(85) 99222-1188", visitas: 3, ultimo_corte: "12/08/2026", gasto_total: 180 },
  { id: "cli_3", barbearia_id: "brb_1", nome: "Felipe Souza", whatsapp: "(85) 98877-6655", visitas: 12, ultimo_corte: "05/08/2026", gasto_total: 1140 },
  { id: "cli_4", barbearia_id: "brb_1", nome: "Ricardo Lima", whatsapp: "(85) 99555-3344", visitas: 1, ultimo_corte: "12/08/2026", gasto_total: 55 },
];

export const horariosDisponiveis = [
  { hora: "09:00", ocupacao: "livre" },
  { hora: "09:40", ocupacao: "livre" },
  { hora: "10:20", ocupacao: "quase" },
  { hora: "11:00", ocupacao: "quase" },
  { hora: "13:00", ocupacao: "livre" },
  { hora: "14:00", ocupacao: "quase" },
  { hora: "15:00", ocupacao: "livre" },
  { hora: "16:00", ocupacao: "quase" },
  { hora: "17:00", ocupacao: "livre" },
  { hora: "18:00", ocupacao: "quase" },
] as const;

export const brl = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const getBarbeariaBySlug = (slug: string) =>
  barbearias.find((b) => b.slug === slug);

export const byTenant = <T extends { barbearia_id: string }>(list: T[], id: string) =>
  list.filter((i) => i.barbearia_id === id);