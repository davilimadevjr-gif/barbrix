// Fonte única dos modelos (templates) do WhatsApp do Barbrix. Seguro para navegador e servidor.
// Ao mudar qualquer texto, aumente VERSAO_MODELOS: o servidor reenvia o modelo à Meta na próxima sincronização.
export const VERSAO_MODELOS = 2;

export type NomeModelo = "barbrix_lembrete" | "barbrix_lembrete_aviso" | "barbrix_retomada" | "barbrix_mensagem";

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
