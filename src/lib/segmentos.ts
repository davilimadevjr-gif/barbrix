// Dicionário de segmentos: termos e sugestões por tipo de estabelecimento.
// Novo segmento = nova entrada aqui (e no CHECK de barbearias.segmento).

export type Segmento =
  | "barbearia" | "salao" | "estetica" | "manicure"
  | "sobrancelhas" | "cilios" | "massoterapia" | "outros";

export interface ServicoSugerido { nome: string; categoria: string; duracao: number; preco: number }

export interface Termos {
  segmento: Segmento;
  rotulo: string;              // nome do segmento
  estabelecimento: string;     // "barbearia", "salão", "clínica"…
  profissional: string;        // singular minúsculo
  profissionais: string;       // plural minúsculo
  atendimento: string;         // "atendimento", "procedimento", "sessão"
  atendimentos: string;
  exemploServico: string;
  sugestoes: ServicoSugerido[];
}

const base = { atendimento: "atendimento", atendimentos: "atendimentos" };

export const SEGMENTOS: Record<Segmento, Termos> = {
  barbearia: { ...base, segmento: "barbearia", rotulo: "Barbearia", estabelecimento: "barbearia", profissional: "barbeiro", profissionais: "barbeiros", exemploServico: "Corte degradê",
    sugestoes: [{ nome: "Corte", categoria: "Cabelo", duracao: 30, preco: 40 }, { nome: "Barba", categoria: "Barba", duracao: 30, preco: 30 }, { nome: "Corte + barba", categoria: "Combo", duracao: 60, preco: 65 }] },
  salao: { ...base, segmento: "salao", rotulo: "Salão de beleza", estabelecimento: "salão", profissional: "profissional", profissionais: "profissionais", exemploServico: "Escova",
    sugestoes: [{ nome: "Escova", categoria: "Cabelo", duracao: 45, preco: 60 }, { nome: "Coloração", categoria: "Cabelo", duracao: 120, preco: 180 }, { nome: "Corte feminino", categoria: "Cabelo", duracao: 60, preco: 90 }, { nome: "Hidratação", categoria: "Tratamento", duracao: 45, preco: 80 }] },
  estetica: { segmento: "estetica", rotulo: "Clínica de estética", estabelecimento: "clínica", profissional: "profissional", profissionais: "profissionais", atendimento: "procedimento", atendimentos: "procedimentos", exemploServico: "Limpeza de pele",
    sugestoes: [{ nome: "Limpeza de pele", categoria: "Facial", duracao: 60, preco: 150 }, { nome: "Drenagem linfática", categoria: "Corporal", duracao: 60, preco: 120 }, { nome: "Peeling", categoria: "Facial", duracao: 45, preco: 180 }] },
  manicure: { ...base, segmento: "manicure", rotulo: "Manicure e pedicure", estabelecimento: "estúdio", profissional: "manicure", profissionais: "manicures", exemploServico: "Pé e mão",
    sugestoes: [{ nome: "Mão", categoria: "Unhas", duracao: 40, preco: 30 }, { nome: "Pé", categoria: "Unhas", duracao: 40, preco: 35 }, { nome: "Pé e mão", categoria: "Unhas", duracao: 80, preco: 60 }, { nome: "Alongamento em gel", categoria: "Unhas", duracao: 120, preco: 150 }] },
  sobrancelhas: { ...base, segmento: "sobrancelhas", rotulo: "Design de sobrancelhas", estabelecimento: "estúdio", profissional: "designer", profissionais: "designers", exemploServico: "Design com henna",
    sugestoes: [{ nome: "Design simples", categoria: "Sobrancelhas", duracao: 30, preco: 40 }, { nome: "Design com henna", categoria: "Sobrancelhas", duracao: 45, preco: 60 }, { nome: "Brow lamination", categoria: "Sobrancelhas", duracao: 60, preco: 120 }] },
  cilios: { ...base, segmento: "cilios", rotulo: "Extensão de cílios", estabelecimento: "estúdio", profissional: "lash designer", profissionais: "lash designers", exemploServico: "Volume brasileiro",
    sugestoes: [{ nome: "Fio a fio", categoria: "Cílios", duracao: 120, preco: 150 }, { nome: "Volume brasileiro", categoria: "Cílios", duracao: 120, preco: 170 }, { nome: "Manutenção", categoria: "Cílios", duracao: 60, preco: 90 }] },
  massoterapia: { segmento: "massoterapia", rotulo: "Massoterapia", estabelecimento: "espaço", profissional: "terapeuta", profissionais: "terapeutas", atendimento: "sessão", atendimentos: "sessões", exemploServico: "Massagem relaxante",
    sugestoes: [{ nome: "Massagem relaxante", categoria: "Massagem", duracao: 60, preco: 120 }, { nome: "Quick massage", categoria: "Massagem", duracao: 20, preco: 50 }, { nome: "Pedras quentes", categoria: "Massagem", duracao: 90, preco: 180 }] },
  outros: { ...base, segmento: "outros", rotulo: "Outros (beleza e bem-estar)", estabelecimento: "estabelecimento", profissional: "profissional", profissionais: "profissionais", exemploServico: "Serviço", sugestoes: [] },
};

export const LISTA_SEGMENTOS = Object.values(SEGMENTOS);

export function termos(segmento?: string | null): Termos {
  return SEGMENTOS[(segmento ?? "barbearia") as Segmento] ?? SEGMENTOS.barbearia;
}

/** Primeira letra maiúscula. */
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
