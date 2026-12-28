import { useState } from "react";
import { Star } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { avaliarAtendimento } from "@/lib/divulgacao.functions";

export function Avaliar({ slug, sessao, agendamento, aoEnviar }: { slug: string; sessao: string; agendamento: string; aoEnviar: () => void }) {
  const [nota, setNota] = useState(0);
  const [comentario, setComentario] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const enviar = async () => {
    setOcupado(true);
    try {
      const r = await avaliarAtendimento({ data: { slug, sessao, agendamento, nota, comentario } });
      if (!r.ok) toast.error(r.erro);
      else { toast.success("Obrigado pela avaliação!"); aoEnviar(); }
    } catch {
      toast.error("Não foi possível enviar agora.");
    } finally {
      setOcupado(false);
    }
  };
  return (
    <div className="mt-3 border-t border-border pt-3">
      <div className="flex items-center gap-1" role="radiogroup" aria-label="Sua nota">
        <span className="mr-1 text-xs text-muted-foreground">Avaliar:</span>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={nota === n} aria-label={`${n} ${n === 1 ? "estrela" : "estrelas"}`} onClick={() => setNota(n)} className="grid h-10 w-10 place-items-center">
            <Star className={`h-5 w-5 ${n <= nota ? "fill-brand text-brand" : "text-muted-foreground/50"}`} />
          </button>
        ))}
      </div>
      {nota > 0 && (
        <>
          <Textarea aria-label="Comentário" rows={2} maxLength={600} placeholder="Como foi? (opcional)" value={comentario} onChange={(e) => setComentario(e.target.value)} />
          <p className="mt-1 text-xs text-muted-foreground">Seu primeiro nome aparece junto na página.</p>
          <Button size="sm" className="mt-2 rounded-full" disabled={ocupado} onClick={enviar}>Enviar avaliação</Button>
        </>
      )}
    </div>
  );
}
