// Normalização e validação dos links de redes sociais (espelha a validação do banco).
export type ChaveRede = "instagram" | "facebook" | "tiktok" | "youtube" | "whatsapp" | "maps" | "site";
export interface RedesSociais {
  instagram?: string; facebook?: string; tiktok?: string; youtube?: string;
  whatsapp?: string; maps?: string; site?: string;
  outro?: { nome: string; url: string };
}

export const REDES: { chave: ChaveRede; nome: string; dica: string }[] = [
  { chave: "instagram", nome: "Instagram", dica: "@suabarbearia ou link" },
  { chave: "facebook", nome: "Facebook", dica: "@pagina ou link" },
  { chave: "tiktok", nome: "TikTok", dica: "@perfil ou link" },
  { chave: "youtube", nome: "YouTube", dica: "@canal ou link" },
  { chave: "whatsapp", nome: "WhatsApp", dica: "(85) 99999-9999 ou link" },
  { chave: "maps", nome: "Google Maps / avaliações", dica: "link do Google Maps" },
  { chave: "site", nome: "Site", dica: "suabarbearia.com.br" },
];

const BASE: Partial<Record<ChaveRede, (u: string) => string>> = {
  instagram: (u) => `https://instagram.com/${u}`,
  facebook: (u) => `https://facebook.com/${u}`,
  tiktok: (u) => `https://www.tiktok.com/@${u}`,
  youtube: (u) => `https://www.youtube.com/@${u}`,
};

const URL_OK = /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/[^\s<>"]*)?$/i;

/** Devolve a URL https normalizada, "" se vazio, ou lança erro com mensagem clara. */
export function normalizarLink(chave: ChaveRede | "outro", valor: string): string {
  let v = valor.trim();
  if (!v) return "";
  if (/^(javascript|data|vbscript|file):/i.test(v)) throw new Error("Esse tipo de link não é permitido.");
  if (chave === "whatsapp" && /^[\d\s()+-]+$/.test(v)) {
    let d = v.replace(/\D/g, "");
    if (d.length < 10) throw new Error("WhatsApp inválido. Use DDD + número.");
    if (d.length <= 11) d = `55${d}`;
    return `https://wa.me/${d}`;
  }
  const base = chave !== "outro" ? BASE[chave] : undefined;
  if (base && /^@?[\w.-]+$/.test(v) && !v.includes(".") ) return base(v.replace(/^@/, ""));
  if (base && /^@[\w.-]+$/.test(v)) return base(v.slice(1));
  if (/^http:\/\//i.test(v)) v = v.replace(/^http:/i, "https:");
  if (!/^https:\/\//i.test(v)) {
    if (/^[a-z][a-z0-9+.-]*:/i.test(v) && !/^[\w-]+\.[a-z]/i.test(v)) throw new Error("Use um link que comece com https://");
    v = `https://${v}`;
  }
  if (v.length > 500 || !URL_OK.test(v)) throw new Error("Link inválido. Confira o endereço.");
  return v;
}

export function normalizarRedes(r: RedesSociais): { redes: RedesSociais; erros: Record<string, string> } {
  const redes: RedesSociais = {};
  const erros: Record<string, string> = {};
  for (const { chave } of REDES) {
    try { const u = normalizarLink(chave, r[chave] ?? ""); if (u) redes[chave] = u; }
    catch (e) { erros[chave] = (e as Error).message; }
  }
  if (r.outro && (r.outro.url.trim() || r.outro.nome.trim())) {
    try {
      const u = normalizarLink("outro", r.outro.url);
      const nome = r.outro.nome.trim();
      if (!nome || nome.length > 40) throw new Error("Dê um nome (até 40 letras) para esse link.");
      if (!u) throw new Error("Informe o link.");
      redes.outro = { nome, url: u };
    } catch (e) { erros["outro"] = (e as Error).message; }
  }
  return { redes, erros };
}

export function temRedes(r?: RedesSociais | null) {
  return !!r && (REDES.some(({ chave }) => !!r[chave]) || !!r.outro?.url);
}
