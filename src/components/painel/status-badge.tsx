const STATUS: Record<string, [rotulo: string, cor: string]> = {
  confirmado: ["Confirmado", "bg-success/15 text-foreground [&>i]:bg-success"],
  pendente: ["Pendente", "bg-warning/20 text-foreground [&>i]:bg-warning"],
  concluido: ["Concluído", "bg-muted text-muted-foreground [&>i]:bg-muted-foreground"],
  cancelado: ["Cancelado", "bg-destructive/10 text-destructive [&>i]:bg-destructive"],
  falta: ["Faltou", "bg-destructive/10 text-destructive [&>i]:bg-destructive"],
};

export function StatusBadge({ status }: { status: string }) {
  const [rotulo, cor] = STATUS[status] ?? [status, "bg-muted [&>i]:bg-muted-foreground"];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${cor}`}>
      <i aria-hidden className="h-1.5 w-1.5 rounded-full" />
      {rotulo}
    </span>
  );
}
