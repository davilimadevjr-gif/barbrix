/** Etapas do pedido da loja e o que cada uma grava no banco (status conta no Financeiro só em "entregue"). */
export type EtapaLoja = "novo" | "separado" | "pronto" | "entregue" | "cancelado";

export const ETAPAS_LOJA: { id: EtapaLoja; nome: string }[] = [
  { id: "novo", nome: "Novo" },
  { id: "separado", nome: "Separado" },
  { id: "pronto", nome: "Pronto para retirar" },
  { id: "entregue", nome: "Entregue" },
  { id: "cancelado", nome: "Cancelado" },
];

export function etapaAtual(p: { status: string; etapa: string | null }): EtapaLoja {
  if (p.status === "cancelado") return "cancelado";
  if (p.status === "entregue" || p.status === "pago") return "entregue";
  return (p.etapa as EtapaLoja) ?? "novo";
}

/** Próxima etapa no fluxo normal (null quando acabou). */
export function proximaEtapa(e: EtapaLoja): EtapaLoja | null {
  return ({ novo: "separado", separado: "pronto", pronto: "entregue" } as const)[e as "novo"] ?? null;
}

/** Campos gravados ao mudar para a etapa. */
export function camposEtapa(e: EtapaLoja): { status: string; etapa: string | null } {
  if (e === "entregue") return { status: "entregue", etapa: null };
  if (e === "cancelado") return { status: "cancelado", etapa: null };
  return { status: "pendente", etapa: e };
}

/** Texto sem acento e em minúsculas, para busca. */
export function normalizarBusca(t: string) {
  return t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

export interface ProdutoVitrine {
  nome: string;
  descricao: string;
  categoria?: string;
  preco: number;
  preco_original?: number;
  mais_vendido?: boolean;
}

/** Filtra por busca (nome/descrição/categoria) e categoria. */
export function filtrarProdutos<T extends ProdutoVitrine>(lista: T[], busca: string, categoria: string): T[] {
  const q = normalizarBusca(busca);
  return lista.filter((p) =>
    (!categoria || (p.categoria ?? "") === categoria) &&
    (!q || normalizarBusca(`${p.nome} ${p.descricao} ${p.categoria ?? ""}`).includes(q)),
  );
}

export type OrdemLoja = "padrao" | "mais_vendidos" | "menor_preco" | "promocoes";

export function emPromocao(p: ProdutoVitrine) {
  return p.preco_original != null && Number(p.preco) < Number(p.preco_original);
}

export function ordenarProdutos<T extends ProdutoVitrine>(lista: T[], ordem: OrdemLoja): T[] {
  const l = [...lista];
  if (ordem === "menor_preco") l.sort((a, b) => Number(a.preco) - Number(b.preco));
  if (ordem === "mais_vendidos") l.sort((a, b) => Number(!!b.mais_vendido) - Number(!!a.mais_vendido));
  if (ordem === "promocoes") l.sort((a, b) => Number(emPromocao(b)) - Number(emPromocao(a)));
  return l;
}

export function descontoPercentual(p: ProdutoVitrine) {
  if (!emPromocao(p)) return 0;
  return Math.round((1 - Number(p.preco) / Number(p.preco_original)) * 100);
}

/** "termina hoje", "termina amanhã", "termina em 3 dias". */
export function textoFimPromocao(fim: string | null | undefined, agora = new Date()) {
  if (!fim) return "";
  const dias = Math.ceil((new Date(fim).getTime() - agora.getTime()) / 86_400_000);
  if (dias <= 0) return "";
  if (dias === 1) return "termina em menos de 1 dia";
  return `termina em ${dias} dias`;
}

/** Categorias distintas, em ordem alfabética. */
export function categoriasDe(lista: { categoria?: string }[]) {
  return [...new Set(lista.map((p) => (p.categoria ?? "").trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
}
