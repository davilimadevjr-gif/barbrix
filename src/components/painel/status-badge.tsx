export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    confirmado: "bg-success/15 text-foreground",
    pendente: "bg-warning/20 text-foreground",
    concluido: "bg-muted text-muted-foreground",
    cancelado: "bg-destructive/10 text-destructive",
    falta: "bg-destructive/15 text-destructive",
  };
  return (
    <span className={`rounded-full px-2.5 py-1 text-xs capitalize ${map[status] ?? "bg-muted"}`}>
      {status}
    </span>
  );
}