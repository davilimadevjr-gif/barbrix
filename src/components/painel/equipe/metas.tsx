import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FormDialog } from "@/components/painel/form-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { chamarEquipe, type Meta } from "@/lib/equipe";
import { bancoNovo } from "@/lib/opcoes-servicos";
import { hojeISO } from "@/lib/tipos";
import { useTenant } from "@/lib/tenant";
import { ProgressoMeta } from "./progresso-meta";

export function MetasEquipe() {
  const { barbearia } = useTenant();
  const qc = useQueryClient();
  const mes = `${hojeISO(barbearia.fuso).slice(0, 7)}-01`;
  const [editando, setEditando] = useState<Meta | null>(null);
  const q = useQuery({
    queryKey: ["metas", barbearia.id, mes],
    queryFn: () => chamarEquipe<Meta[]>("metas_da_equipe", { _barbearia_id: barbearia.id, _mes: mes }),
  });
  if (q.isError) return <p role="alert" className="mt-8 text-sm text-muted-foreground">Não foi possível carregar as metas.</p>;
  if (!q.data?.length) return null;
  return (
    <section className="mt-8">
      <h2 className="font-display text-lg font-semibold">Metas do mês</h2>
      <p className="text-sm text-muted-foreground">Contam os atendimentos concluídos, sem produtos. A meta vale até você mudar.</p>
      <ul className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {q.data.map((m) => (
          <li key={m.barbeiro_id} className="rounded-2xl border border-border bg-card p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="truncate font-medium">{m.nome}</p>
              <Button size="sm" variant="outline" className="rounded-full" aria-label={`Definir meta de ${m.nome}`} onClick={() => setEditando(m)}>Definir meta</Button>
            </div>
            <ProgressoMeta meta={m} />
          </li>
        ))}
      </ul>
      <FormDialog
        key={editando?.barbeiro_id}
        open={!!editando}
        onOpenChange={(o) => !o && setEditando(null)}
        titulo={`Meta de ${editando?.nome ?? ""}`}
        descricao="Deixe 0 no que não quiser acompanhar."
        onSubmit={async (f) => {
          const { error } = await bancoNovo.from("metas").upsert({
            barbeiro_id: editando!.barbeiro_id,
            barbearia_id: barbearia.id,
            mes,
            faturamento: Number(f.get("faturamento")) || 0,
            atendimentos: Math.round(Number(f.get("atendimentos")) || 0),
          });
          if (error) { toast.error("Não foi possível salvar a meta."); return; }
          await qc.invalidateQueries({ queryKey: ["metas", barbearia.id] });
          setEditando(null);
          toast.success("Meta salva");
        }}
      >
        <label className="block text-sm font-medium">Faturamento (R$)
          <Input name="faturamento" type="number" min={0} step="0.01" className="mt-1" defaultValue={Number(editando?.meta_faturamento ?? 0)} />
        </label>
        <label className="block text-sm font-medium">Atendimentos
          <Input name="atendimentos" type="number" min={0} step={1} className="mt-1" defaultValue={editando?.meta_atendimentos ?? 0} />
        </label>
      </FormDialog>
    </section>
  );
}
