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

/** Próximo aniversário a partir de hoje (YYYY-MM-DD no fuso da loja). 29/02 vira 28/02 em anos comuns. */
export function proximoAniversario(aniversario: string | null | undefined, hoje: string): { dias: number; data: string; dia: number; mes: number } | null {
  const m = /^\d{4}-(\d{2})-(\d{2})/.exec(aniversario ?? "");
  if (!m) return null;
  const mes = Number(m[1]), dia = Number(m[2]);
  const ano = Number(hoje.slice(0, 4));
  const bissexto = (a: number) => (a % 4 === 0 && a % 100 !== 0) || a % 400 === 0;
  const em = (a: number) => `${a}-${String(mes).padStart(2, "0")}-${String(mes === 2 && dia === 29 && !bissexto(a) ? 28 : dia).padStart(2, "0")}`;
  let data = em(ano);
  if (data < hoje) data = em(ano + 1);
  const dias = Math.round((Date.parse(`${data}T00:00:00Z`) - Date.parse(`${hoje}T00:00:00Z`)) / 86400000);
  return { dias, data, dia, mes };
}

/** Lembrança no aparelho: "salvo" nunca pergunta de novo; "depois" volta a perguntar após 90 dias. */
const DIAS_PULAR = 90;
export function anivLembrado(slug: string, agora = Date.now()): boolean {
  if (typeof localStorage === "undefined") return false;
  const v = localStorage.getItem(`operah:aniv:${slug}`);
  if (v === "salvo") return true;
  const t = Number(v?.startsWith("depois:") ? v.slice(7) : NaN);
  return Number.isFinite(t) && agora - t < DIAS_PULAR * 86400000;
}
export function lembrarAniv(slug: string, tipo: "salvo" | "depois") {
  try { localStorage.setItem(`operah:aniv:${slug}`, tipo === "salvo" ? "salvo" : `depois:${Date.now()}`); } catch { /* modo privado */ }
}
