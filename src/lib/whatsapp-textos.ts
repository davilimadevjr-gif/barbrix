// Fonte única dos textos automáticos do WhatsApp. {{1}}, {{2}}… são trocados por textoWA.
export const TEXTOS_WA = {
  lembrete:
    "Olá, {{1}}! Passando para lembrar do seu horário na {{2}}: {{3}} no dia {{4}} às {{5}}. Responda CONFIRMAR ou CANCELAR.",
  lembrete_aviso:
    "Oi {{1}}! Passando para lembrar: seu horário na {{2}} ({{3}}) é no dia {{4}}, às {{5}}. Até já!",
  mensagem:
    "Olá, {{1}}! Uma mensagem da {{2}} para você: {{3}} Se não quiser mais receber mensagens como esta, responda PARAR.",
  fid_aniversario:
    "Feliz aniversário, {{1}}! {{2}} e toda a equipe da {{3}} desejam um dia incrível. Você tem {{4}} pontos no nosso programa de fidelidade. Se não quiser mais receber mensagens como esta, responda PARAR.",
  fid_pontos:
    "Olá, {{1}}! Obrigado pela visita com {{2}} na {{3}}. Você ganhou mais 1 ponto e agora tem {{4}} pontos no programa de fidelidade, que vale {{5}}. Se não quiser mais receber mensagens como esta, responda PARAR.",
  fid_faltam:
    "Olá, {{1}}! Faltam só {{2}} visitas para você ganhar {{3}} no programa de fidelidade da {{4}}. {{5}} já está esperando seu próximo horário. Se não quiser mais receber mensagens como esta, responda PARAR.",
} as const;

export type NomeTexto = keyof typeof TEXTOS_WA;

export function textoWA(nome: NomeTexto, valores: string[]): string {
  return TEXTOS_WA[nome].replace(/\{\{(\d+)\}\}/g, (_, n: string) => valores[Number(n) - 1] ?? "");
}

// ---------- Atendente IA ----------
export const SO_TEXTO = "Não consegui entender essa mensagem. Pode escrever o que precisa ou mandar um áudio curto? 🙂";

// valor que o banco grava sozinho: fala em "barbearia" mesmo em outros segmentos, então não conta como escolha do dono
const SAUDACAO_DE_FABRICA = "Olá! Sou a atendente virtual da barbearia. Posso marcar seu horário?";

/** Abertura da primeira mensagem de uma conversa: a saudação do painel (ou uma com o nome) e o aviso de que é um atendimento virtual. */
export function aberturaAtendente(p: { saudacao?: string | null | undefined; nome: string; barbearia: string }) {
  const escrita = p.saudacao?.trim();
  const saudacao = escrita && escrita !== SAUDACAO_DE_FABRICA ? escrita : `Olá! Sou ${p.nome}, do atendimento virtual de ${p.barbearia}.`;
  const aviso = /virtual/i.test(saudacao) ? "Para falar com uma pessoa, é só pedir." : "Sou um atendimento virtual; para falar com uma pessoa, é só pedir.";
  return `${saudacao}\n${aviso}`;
}
