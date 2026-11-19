import { Facebook, Globe, Instagram, Link2, MapPin, MessageCircle, Music2, Youtube } from "lucide-react";
import { REDES, temRedes, type ChaveRede, type RedesSociais } from "@/lib/redes";

const ICONES: Record<ChaveRede, typeof Globe> = {
  instagram: Instagram, facebook: Facebook, tiktok: Music2, youtube: Youtube,
  whatsapp: MessageCircle, maps: MapPin, site: Globe,
};

/** Ícones clicáveis; não renderiza nada se nenhum link estiver preenchido. */
export function IconesRedes({ redes, className = "" }: { redes?: RedesSociais | null | undefined; className?: string }) {
  if (!redes || !temRedes(redes)) return null;
  const itens = REDES.filter(({ chave }) => /^https:\/\//.test(redes[chave] ?? ""));
  const outro = redes.outro && /^https:\/\//.test(redes.outro.url) ? redes.outro : null;
  const cls = "flex h-9 w-9 items-center justify-center rounded-full border border-border bg-background text-muted-foreground transition-colors hover:border-brand hover:text-foreground";
  return (
    <nav aria-label="Redes sociais" className={`flex flex-wrap gap-2 ${className}`}>
      {itens.map(({ chave, nome }) => {
        const I = ICONES[chave];
        return (
          <a key={chave} href={redes[chave]} target="_blank" rel="noopener noreferrer" aria-label={nome} title={nome} className={cls}>
            <I className="h-4 w-4" />
          </a>
        );
      })}
      {outro && (
        <a href={outro.url} target="_blank" rel="noopener noreferrer" aria-label={outro.nome} title={outro.nome} className={cls}>
          <Link2 className="h-4 w-4" />
        </a>
      )}
    </nav>
  );
}
