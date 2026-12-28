import { useRef, useState } from "react";
import { ImagePlus, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { enviarFoto } from "@/lib/upload";

export const MAXIMO_FOTOS = 12;

export function GaleriaForm({ fotos, onChange }: { fotos: string[]; onChange: (fotos: string[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [enviando, setEnviando] = useState(false);
  const adicionar = async (arquivos: File[]) => {
    setEnviando(true);
    const novas = [...fotos];
    try {
      for (const a of arquivos.slice(0, MAXIMO_FOTOS - fotos.length)) novas.push(await enviarFoto(a, "galeria"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível enviar a foto");
    } finally {
      // As que já subiram ficam, mesmo que uma falhe.
      onChange(novas);
      setEnviando(false);
      if (input.current) input.current.value = "";
    }
  };
  return (
    <div className="space-y-1.5">
      <p className="text-sm font-medium">Galeria ({fotos.length}/{MAXIMO_FOTOS})</p>
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {fotos.map((f, i) => (
          <li key={f} className="relative aspect-square overflow-hidden rounded-xl bg-muted">
            <img src={f} alt={`Foto ${i + 1} da galeria`} className="h-full w-full object-cover" />
            <button type="button" aria-label={`Remover foto ${i + 1}`} onClick={() => onChange(fotos.filter((x) => x !== f))} className="absolute right-1 top-1 grid h-8 w-8 place-items-center rounded-full bg-foreground/75 text-background">
              <X className="h-4 w-4" />
            </button>
          </li>
        ))}
        {fotos.length < MAXIMO_FOTOS && (
          <li>
            <button type="button" disabled={enviando} onClick={() => input.current?.click()} className="grid aspect-square w-full place-items-center rounded-xl border border-dashed border-input text-xs text-muted-foreground hover:bg-accent">
              <span className="flex flex-col items-center gap-1">
                {enviando ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
                {enviando ? "Enviando…" : "Adicionar"}
              </span>
            </button>
          </li>
        )}
      </ul>
      <input ref={input} type="file" multiple accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => adicionar([...(e.target.files ?? [])])} />
    </div>
  );
}
