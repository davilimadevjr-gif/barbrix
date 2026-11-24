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
