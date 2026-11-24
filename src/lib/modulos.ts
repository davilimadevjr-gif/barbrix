import { termos, type Perfil } from "./segmentos";

/** Módulos opcionais do painel (os essenciais sempre aparecem). */
export const MODULOS = [
  { id: "produtos", rotulo: "Produtos e loja" },
  { id: "atendente", rotulo: "Atendente IA" },
  { id: "conversas", rotulo: "Conversas" },
  { id: "clube", rotulo: "Cartões e pacotes" },
  { id: "financeiro", rotulo: "Financeiro" },
  { id: "comissoes", rotulo: "Comissões" },
] as const;
export type Modulo = (typeof MODULOS)[number]["id"];
const TODOS: Modulo[] = MODULOS.map((m) => m.id);

const OCULTOS_POR_PERFIL: Partial<Record<Perfil, Modulo[]>> = {
  consultoria: ["produtos", "clube"],
  educacao: ["produtos"],
  residencial: ["clube"],
  eventos: ["produtos"],
};

export function modulosPadrao(segmento?: string | null): Modulo[] {
  const oc = OCULTOS_POR_PERFIL[termos(segmento).perfil] ?? [];
  return TODOS.filter((m) => !oc.includes(m));
}

/** Módulos visíveis: escolha do estabelecimento ou padrão do tipo de negócio. */
export function modulosAtivos(segmento?: string | null, escolhidos?: string[] | null): Modulo[] {
  if (!escolhidos) return modulosPadrao(segmento);
  return TODOS.filter((m) => escolhidos.includes(m));
}
