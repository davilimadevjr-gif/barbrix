// Fonte única dos modelos (templates) do WhatsApp do Operah. Seguro para navegador e servidor.
// Ao mudar qualquer texto, aumente VERSAO_MODELOS: o servidor reenvia o modelo à Meta na próxima sincronização.
export const VERSAO_MODELOS = 2;

export type NomeModelo = "barbrix_lembrete" | "barbrix_lembrete_aviso" | "barbrix_retomada" | "barbrix_mensagem"
  | "operah_fid_aniversario" | "operah_fid_pontos" | "operah_fid_faltam";

export interface ModeloWA {
  nome: NomeModelo;
  rotulo: string;
  categoria: "UTILITY" | "MARKETING";
  idioma: "pt_BR";
  corpo: string;
  exemplos: string[];
  botoes: string[];
}

export const MODELOS_WA: ModeloWA[] = [
  {
    nome: "barbrix_lembrete",
    rotulo: "1º lembrete (com Confirmar e Cancelar)",
    categoria: "UTILITY",
    idioma: "pt_BR",
    corpo: "Olá, {{1}}! Passando para lembrar do seu horário na {{2}}: {{3}} no dia {{4}} às {{5}}. Você pode confirmar ou cancelar tocando em um dos botões abaixo.",
    exemplos: ["João", "Barbearia Exemplo", "Corte", "21/11", "10:00"],
    botoes: ["Confirmar", "Cancelar"],
  },
  {
    nome: "barbrix_lembrete_aviso",
    rotulo: "2º lembrete (só aviso)",
    categoria: "UTILITY",
    idioma: "pt_BR",
    corpo: "Oi {{1}}! Passando para lembrar: seu horário na {{2}} ({{3}}) é no dia {{4}}, às {{5}}. Até já!",
    exemplos: ["João", "Barbearia Exemplo", "Corte", "20/11", "14:30"],
    botoes: [],
  },
  {
    nome: "barbrix_retomada",
    rotulo: "Retomada de conversa (após 24 h)",
    categoria: "UTILITY",
    idioma: "pt_BR",
    corpo: "Olá! Aqui é a equipe da barbearia, respondendo à sua mensagem. Pode responder esta conversa para continuarmos o atendimento?",
    exemplos: [],
    botoes: [],
  },
  {
    nome: "barbrix_mensagem",
    rotulo: "Mensagens automáticas (retorno, aniversário, avaliação, reativação)",
    categoria: "MARKETING",
    idioma: "pt_BR",
    corpo: "Olá, {{1}}! Uma mensagem da {{2}} para você: {{3}} Se não quiser mais receber mensagens como esta, responda PARAR.",
    exemplos: ["João", "Barbearia Exemplo", "Faz 30 dias desde o seu último corte. Que tal agendar o próximo?"],
    botoes: [],
  },
  // Fidelidade (modelos novos: são criados na WABA ao sincronizar, sem mexer nos já aprovados)
  {
    nome: "operah_fid_aniversario",
    rotulo: "Fidelidade · aniversário",
    categoria: "MARKETING",
    idioma: "pt_BR",
    corpo: "Feliz aniversário, {{1}}! {{2}} e toda a equipe da {{3}} desejam um dia incrível. Você tem {{4}} pontos no nosso programa de fidelidade. Se não quiser mais receber mensagens como esta, responda PARAR.",
    exemplos: ["João", "Carlos", "Barbearia Exemplo", "7"],
    botoes: [],
  },
  {
    nome: "operah_fid_pontos",
    rotulo: "Fidelidade · pontos após a visita",
    categoria: "MARKETING",
    idioma: "pt_BR",
    corpo: "Olá, {{1}}! Obrigado pela visita com {{2}} na {{3}}. Você ganhou mais 1 ponto e agora tem {{4}} pontos no programa de fidelidade, que vale {{5}}. Se não quiser mais receber mensagens como esta, responda PARAR.",
    exemplos: ["João", "Carlos", "Barbearia Exemplo", "4", "1 serviço grátis"],
    botoes: [],
  },
  {
    nome: "operah_fid_faltam",
    rotulo: "Fidelidade · visitas restantes",
    categoria: "MARKETING",
    idioma: "pt_BR",
    corpo: "Olá, {{1}}! Faltam só {{2}} visitas para você ganhar {{3}} no programa de fidelidade da {{4}}. {{5}} já está esperando seu próximo horário. Se não quiser mais receber mensagens como esta, responda PARAR.",
    exemplos: ["João", "2", "1 serviço grátis", "Barbearia Exemplo", "Carlos"],
    botoes: [],
  },
];

/** Corpo no formato da API de modelos da Meta. */
export function componentesMeta(m: ModeloWA) {
  const c: Record<string, unknown>[] = [
    { type: "BODY", text: m.corpo, ...(m.exemplos.length ? { example: { body_text: [m.exemplos] } } : {}) },
  ];
  if (m.botoes.length) c.push({ type: "BUTTONS", buttons: m.botoes.map((t) => ({ type: "QUICK_REPLY", text: t })) });
  return c;
}

export const STATUS_MODELO: Record<string, string> = {
  APPROVED: "Aprovado",
  PENDING: "Em análise",
  IN_APPEAL: "Em recurso",
  REJECTED: "Rejeitado",
  PAUSED: "Pausado",
  DISABLED: "Desativado",
  NAO_CRIADO: "Não criado",
  SEM_PERMISSAO: "Sem permissão",
  ERRO: "Erro ao enviar",
};
