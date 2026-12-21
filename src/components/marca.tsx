import logo from "@/assets/marrqa-logo.png.asset.json";
import { cn } from "@/lib/utils";

export const NOME_MARCA = "Marrqá";

/** Símbolo da marca (MQ). Usa a cor do texto ao redor, então serve em fundo claro ou escuro. */
export function LogoMarca({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("inline-block h-6 w-6 shrink-0 bg-current", className)}
      style={{
        maskImage: `url(${logo.url})`,
        maskSize: "contain",
        maskRepeat: "no-repeat",
        maskPosition: "center",
      }}
    />
  );
}
