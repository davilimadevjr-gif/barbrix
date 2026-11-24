// Definições das automações de clientes (seguro para navegador e servidor).
export type TipoAutomacao = "retorno" | "aniversario" | "pos_atendimento" | "reativacao";

export const AUTOMACOES: { tipo: TipoAutomacao; nome: string; descricao: string; rotuloDias: string; dias: number; texto: string }[] = [
  { tipo: "retorno", nome: "Retorno", descricao: "Convida quem está há X dias sem vir.", rotuloDias: "Dias sem vir", dias: 30,
    texto: "Faz {dias} dias desde o seu último atendimento com {barbeiro}. Que tal agendar o próximo?" },
  { tipo: "aniversario", nome: "Aniversário", descricao: "Parabeniza no dia do aniversário.", rotuloDias: "—", dias: 0,
    texto: "Feliz aniversário, {nome}! Desejamos um dia incrível. Passe aqui para ficar no estilo." },
  { tipo: "pos_atendimento", nome: "Pós-atendimento", descricao: "Pede avaliação algumas horas depois do atendimento.", rotuloDias: "Horas depois", dias: 3,
    texto: "Obrigado pela visita! Como foi o atendimento com {barbeiro}? Sua opinião nos ajuda muito." },
  { tipo: "reativacao", nome: "Reativação", descricao: "Chama de volta quem está inativo.", rotuloDias: "Dias sem vir", dias: 60,
    texto: "Sentimos sua falta, {nome}! Já são {dias} dias. Agende seu horário quando quiser." },
];

/** Troca {nome}, {dias}, {barbeiro}. Sem quebras de linha (exigência dos modelos da Meta). */
export function montarTexto(modelo: string, v: { nome: string; dias?: number | null; barbeiro?: string | null }) {
  return modelo
    .replaceAll("{nome}", v.nome.split(" ")[0] || v.nome)
    .replaceAll("{dias}", v.dias == null ? "" : String(v.dias))
    .replaceAll("{barbeiro}", v.barbeiro || "a nossa equipe")
    .replace(/\s+/g, " ").trim().slice(0, 500);
}

/** "PARAR" (e variações) = descadastro. */
export function ehOptout(texto: string) {
  return /^\s*(parar|pare|sair|stop|cancelar inscri[cç][aã]o)\s*[.!]?\s*$/i.test(texto);
}
