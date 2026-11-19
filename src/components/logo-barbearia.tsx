import { cn } from "@/lib/utils";

/** Mostra a logo enviada como imagem; se for só texto (iniciais), mostra as iniciais. */
export function LogoBarbearia({
  logo,
  nome,
  className,
}: {
  logo: string;
  nome: string;
  className?: string;
}) {
  const imagem = /^https?:\/\//.test(logo);
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden bg-brand font-display font-bold text-brand-foreground",
        className,
      )}
    >
      {imagem ? (
        <img src={logo} alt={`Logo da ${nome}`} className="h-full w-full object-cover" />
      ) : (
        logo || nome.slice(0, 2).toUpperCase()
      )}
    </span>
  );
}
