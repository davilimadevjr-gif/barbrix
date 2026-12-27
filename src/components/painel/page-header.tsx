export function PageHeader({
  titulo,
  sub,
  acao,
}: {
  titulo: string;
  sub?: string;
  acao?: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-center md:mb-7 justify-between gap-3">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight md:text-3xl">{titulo}</h1>
        {sub && <p className="mt-1 text-sm text-muted-foreground">{sub}</p>}
      </div>
      {acao}
    </div>
  );
}