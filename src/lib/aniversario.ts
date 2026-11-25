// Aniversário sem ano (dia/mês). Seguro para navegador e servidor; o banco valida de novo.
export const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const DIAS_MES = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function aniversarioValido(dia: number, mes: number) {
  return Number.isInteger(dia) && Number.isInteger(mes) && mes >= 1 && mes <= 12 && dia >= 1 && dia <= DIAS_MES[mes - 1]!;
}

/** "ANIVERSÁRIO 15/03" (ou "aniversario 5-3") → { dia, mes }. */
export function lerAniversarioMensagem(texto: string): { dia: number; mes: number } | null | "invalido" {
  const m = /^\s*anivers[aá]rio\s*:?\s*(\d{1,2})\s*[/.\-]\s*(\d{1,2})(?:\s*[/.\-]\s*\d{2,4})?\s*[.!]?\s*$/i.exec(texto);
  if (!m) return null;
  const dia = Number(m[1]), mes = Number(m[2]);
  return aniversarioValido(dia, mes) ? { dia, mes } : "invalido";
}

export const ORIGEM_ANIVERSARIO: Record<string, string> = { equipe: "Cadastrado pela equipe", cliente: "Informado pelo cliente", whatsapp: "Informado pelo WhatsApp" };

/** Texto pronto para o WhatsApp do aniversariante. */
export function mensagemAniversario(nome: string, loja: string, pontos?: number | null) {
  const p = pontos != null && pontos > 0 ? ` Você tem ${pontos} ${pontos === 1 ? "ponto" : "pontos"} no nosso programa de fidelidade.` : "";
  return `Feliz aniversário, ${nome.split(" ")[0]}! Toda a equipe da ${loja} deseja um dia incrível.${p}`;
}
