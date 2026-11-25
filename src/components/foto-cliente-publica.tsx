import { useEffect, useRef, useState } from "react";
import { Camera, Loader2, Trash2, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { enviarFotoCliente, minhaFotoCliente, removerFotoClientePublico } from "@/lib/foto-cliente.functions";
import { prepararFoto } from "@/lib/foto-cliente";

export function FotoClientePublica({ token, compacto, onFechar }: { token: string; compacto?: boolean; onFechar?: () => void }) {
  const [estado, setEstado] = useState<{ ativo: boolean; url: string | null; nome: string } | null | "erro">(null);
  const [enviando, setEnviando] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    minhaFotoCliente({ data: { token } }).then((r) => setEstado(r.ok ? r : "erro"), () => setEstado("erro"));
  }, [token]);

  if (estado === null) return null;
  if (estado === "erro" || !estado.ativo) return null;

  const escolher = async (f: File | undefined) => {
    if (!f) return;
    setEnviando(true);
    try {
      const p = await prepararFoto(f);
      const r = await enviarFotoCliente({ data: { token, tipo: p.tipo, base64: p.base64 } });
      if (!r.ok) throw new Error(r.erro);
      setEstado({ ...estado, url: r.url ?? p.previa });
      toast.success("Foto salva!");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível enviar."); }
    finally { setEnviando(false); if (input.current) input.current.value = ""; }
  };
  const remover = async () => {
    setEnviando(true);
    const r = await removerFotoClientePublico({ data: { token } }).catch(() => null);
    setEnviando(false);
    if (r?.ok) { setEstado({ ...estado, url: null }); toast.success("Foto removida"); } else toast.error(r?.erro ?? "Não foi possível remover.");
  };

  return (
    <div className="rounded-2xl border border-border bg-card p-4 text-left shadow-[var(--shadow-soft)]">
      <div className="flex items-center gap-4">
        <span className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted">
          {estado.url ? <img src={estado.url} alt="Sua foto de perfil" className="h-full w-full object-cover" /> : <UserRound className="h-7 w-7 text-muted-foreground" />}
          {enviando && <span className="absolute inset-0 flex items-center justify-center bg-background/70"><Loader2 className="h-5 w-5 animate-spin" /></span>}
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-medium">{estado.url ? "Sua foto de perfil" : compacto ? "Adicione sua foto (opcional)" : "Foto de perfil"}</p>
          <p className="text-xs text-muted-foreground">Ajuda a equipe a reconhecer você. Só o estabelecimento vê.</p>
        </div>
      </div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => escolher(e.target.files?.[0])} />
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" className="rounded-full" disabled={enviando} onClick={() => input.current?.click()}><Camera className="mr-1.5 h-4 w-4" />{estado.url ? "Trocar foto" : "Escolher foto"}</Button>
        {estado.url && <Button size="sm" variant="outline" className="rounded-full" disabled={enviando} onClick={remover}><Trash2 className="mr-1.5 h-4 w-4" />Remover</Button>}
        {onFechar && !estado.url && <Button size="sm" variant="ghost" className="rounded-full" onClick={onFechar}>Agora não</Button>}
      </div>
    </div>
  );
}
