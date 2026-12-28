import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { toast } from "sonner";
import { FormDialog } from "@/components/painel/form-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { bancoNovo } from "@/lib/opcoes-servicos";

/** Renomeia e ordena as categorias; a ordem vale na página de reserva. */
export function CategoriasDialog({
  aberto,
  onFechar,
  barbeariaId,
  categorias,
  onSalvo,
}: {
  aberto: boolean;
  onFechar: () => void;
  barbeariaId: string;
  categorias: string[];
  onSalvo: () => Promise<unknown>;
}) {
  const [lista, setLista] = useState<{ de: string; nome: string }[]>([]);
  useEffect(() => {
    if (aberto) setLista(categorias.map((c) => ({ de: c, nome: c })));
  }, [aberto]); // eslint-disable-line react-hooks/exhaustive-deps

  const mover = (i: number, passo: number) => {
    const nova = [...lista];
    [nova[i], nova[i + passo]] = [nova[i + passo]!, nova[i]!];
    setLista(nova);
  };

  return (
    <FormDialog
      open={aberto}
      onOpenChange={(v) => !v && onFechar()}
      titulo="Categorias"
      descricao="A ordem daqui é a ordem na página de reserva."
      onSubmit={async () => {
        try {
          for (const c of lista) {
            const nome = c.nome.trim();
            if (!nome || nome === c.de) continue;
            const { error } = await supabase.from("servicos").update({ categoria: nome }).eq("barbearia_id", barbeariaId).eq("categoria", c.de);
            if (error) throw error;
          }
          const linhas = [...new Set(lista.map((c) => c.nome.trim() || c.de))].map((nome, ordem) => ({ barbearia_id: barbeariaId, nome, ordem }));
          const apagar = await bancoNovo.from("servico_categorias").delete().eq("barbearia_id", barbeariaId);
          if (apagar.error) throw apagar.error;
          const gravar = await bancoNovo.from("servico_categorias").insert(linhas);
          if (gravar.error) throw gravar.error;
          await onSalvo();
          onFechar();
          toast.success("Categorias salvas");
        } catch {
          toast.error("Não foi possível salvar as categorias.");
        }
      }}
    >
      {lista.map((c, i) => (
        <div key={c.de} className="flex items-center gap-2">
          <Input aria-label={`Nome da categoria ${c.de}`} value={c.nome} maxLength={60} onChange={(e) => setLista(lista.map((x, n) => (n === i ? { ...x, nome: e.target.value } : x)))} />
          <Button type="button" size="icon" variant="ghost" aria-label={`Subir ${c.nome}`} disabled={i === 0} onClick={() => mover(i, -1)}><ArrowUp className="h-4 w-4" /></Button>
          <Button type="button" size="icon" variant="ghost" aria-label={`Descer ${c.nome}`} disabled={i === lista.length - 1} onClick={() => mover(i, 1)}><ArrowDown className="h-4 w-4" /></Button>
        </div>
      ))}
    </FormDialog>
  );
}
