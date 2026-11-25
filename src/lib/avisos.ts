/** Helpers de apresentação do sino de avisos. */
export type TipoAviso = "agenda" | "loja" | "atendimento";

export function rotuloContador(n: number) {
  return n > 9 ? "9+" : String(n);
}

export function tempoRelativo(iso: string | null | undefined, agora = Date.now()) {
  if (!iso) return "";
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "";
  const min = Math.max(0, Math.floor((agora - t) / 60000));
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.floor(h / 24);
  return d === 1 ? "ontem" : `há ${d} dias`;
}

export function grupoDia(iso: string | null | undefined, agora = new Date()): "Hoje" | "Ontem" | "Anteriores" {
  if (!iso) return "Anteriores";
  const d = new Date(iso);
  const ini = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate()).getTime();
  if (d.getTime() >= ini) return "Hoje";
  if (d.getTime() >= ini - 86400000) return "Ontem";
  return "Anteriores";
}

export type PrefsAvisos = { som: boolean; tipos: Record<TipoAviso, boolean> };
export const PREFS_PADRAO: PrefsAvisos = { som: true, tipos: { agenda: true, loja: true, atendimento: true } };
