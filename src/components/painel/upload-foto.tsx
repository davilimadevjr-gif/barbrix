import { useRef, useState } from "react";
import { Camera, ImagePlus, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { enviarFoto } from "@/lib/upload";

/**
 * Campo de foto com upload real: o admin escolhe o arquivo do aparelho e o link
 * gerado fica guardado no input escondido (usado pelo formulário).
 */
export function UploadFoto({
  name,
  valor,
  pasta,
  label = "Foto",
  formato = "quadrada",
  compacto = false,
  onChange,
}: {
  name?: string;
  valor?: string;
  pasta: string;
  label?: string;
  formato?: "quadrada" | "larga";
  compacto?: boolean;
  onChange?: (url: string) => void;
}) {
  const [url, setUrl] = useState(valor ?? "");
  const [enviando, setEnviando] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const selecionar = async (arquivo: File | undefined) => {
    if (!arquivo) return;
    setEnviando(true);
    try {
      const link = await enviarFoto(arquivo, pasta);
      setUrl(link);
      onChange?.(link);
      toast.success("Foto enviada");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível enviar a foto");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="min-w-0 space-y-1.5">
      <label className="flex items-center gap-1.5 text-sm font-medium">
        <ImagePlus className="h-4 w-4 shrink-0" /> {label}
      </label>
      {formato === "larga" ? (
        <button
          type="button"
          disabled={enviando}
          aria-label={`${url ? "Trocar foto" : "Escolher foto"}: ${label}`}
          onClick={() => input.current?.click()}
          className={`relative grid aspect-[16/6] w-full cursor-pointer place-items-center overflow-hidden rounded-xl border bg-muted text-sm font-medium transition hover:brightness-95 ${url ? "border-border" : "border-dashed border-input text-muted-foreground"}`}
        >
          {url && <img src={url} alt="" className="absolute inset-0 h-full w-full object-cover" />}
          <span className={`relative flex items-center gap-2 ${url ? "rounded-full bg-foreground/75 px-4 py-2 text-background" : ""}`}>
            {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
            {enviando ? "Enviando…" : url ? "Trocar imagem" : "Escolher imagem"}
          </span>
        </button>
      ) : (
      <div className={compacto ? "grid min-w-0 justify-items-start gap-2" : "grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-3"}>
        <div
          className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-border bg-muted"
        >
          {url ? (
            <img src={url} alt={label} className="h-full w-full object-cover" />
          ) : (
            <span className="flex h-full w-full items-center justify-center text-xs text-muted-foreground">
              sem foto
            </span>
          )}
        </div>
        <Button
          type="button"
          variant="outline"
          className={`h-auto min-h-11 min-w-0 max-w-full whitespace-normal rounded-full px-3 py-2 ${compacto ? "w-full" : "w-fit"}`}
          aria-label={`${url ? "Trocar foto" : "Escolher foto"}: ${label}`}
          disabled={enviando}
          onClick={() => input.current?.click()}
        >
          {enviando ? (
            <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
          ) : (
            <Upload className="mr-1.5 h-4 w-4" />
          )}
          {url ? "Trocar foto" : "Escolher foto"}
        </Button>
      </div>
      )}
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => selecionar(e.target.files?.[0])}
      />
      {name && <input type="hidden" name={name} value={url} />}
    </div>
  );
}
