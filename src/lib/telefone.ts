// Espelho exato de public.telefone_canonico / telefone_valido (o banco é a fonte de verdade;
// aqui só para validar e exibir). Teste: scripts/teste-telefone.ts compara os dois.

/** Chave canônica: só dígitos, com 55 e com o nono dígito em celulares brasileiros. */
export function telefoneCanonico(tel: string | null | undefined): string {
  const bruto = (tel ?? "").trim();
  const internacional = /^(\+|00)/.test(bruto);
  let d = bruto.replace(/\D/g, "");
  if (bruto.startsWith("00")) d = d.slice(2);
  if (!internacional && !d.startsWith("55") && (d.length === 10 || d.length === 11)) d = "55" + d;
  if (d.startsWith("55") && d.length === 12 && "6789".includes(d[4]!)) d = d.slice(0, 4) + "9" + d.slice(4);
  return d;
}

export function telefoneValido(tel: string | null | undefined): boolean {
  const d = telefoneCanonico(tel);
  if (d.startsWith("55") && (d.length === 12 || d.length === 13)) {
    return d[2] !== "0" && d[3] !== "0" &&
      ((d.length === 12 && "2345".includes(d[4]!)) || (d.length === 13 && d[4] === "9"));
  }
  if (d.startsWith("55")) return false;
  return d.length >= 8 && d.length <= 15 && !d.startsWith("0");
}

export const ERRO_TELEFONE = "Telefone inválido. Use DDD + número, ex.: (85) 99968-3515.";

/** Exibição: (85) 99968-3515 / (85) 3222-1234; estrangeiro como +dígitos. */
export function formatarTelefone(tel: string | null | undefined): string {
  const d = telefoneCanonico(tel);
  if (!d) return "";
  if (d.startsWith("55") && d.length === 13) return `(${d.slice(2, 4)}) ${d.slice(4, 9)}-${d.slice(9)}`;
  if (d.startsWith("55") && d.length === 12) return `(${d.slice(2, 4)}) ${d.slice(4, 8)}-${d.slice(8)}`;
  return `+${d}`;
}
