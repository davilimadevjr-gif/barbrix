import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Clock, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/painel/page-header";
import { Campo, ConfirmDialog, FormDialog } from "@/components/painel/form-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { brl, type Servico } from "@/lib/mock-data";
import { useTenant } from "@/lib/tenant";

export const Route = createFileRoute("/painel/servicos")({
  head: () => ({
    meta: [
      { title: "Serviços — Barbrix" },
      {
        name: "description",
        content: "Cadastre e edite serviços da barbearia com preço, duração e categoria.",
      },
      { property: "og:title", content: "Serviços — Barbrix" },
      { property: "og:description", content: "Preço, duração e categoria dos serviços." },
    ],
  }),
  component: Servicos,
});

function Servicos() {
  const { servicos, salvarServico, removerServico } = useTenant();
  const [editando, setEditando] = useState<Servico | null>(null);
  const [aberto, setAberto] = useState(false);
  const [excluir, setExcluir] = useState<Servico | null>(null);

  const abrir = (s: Servico | null) => {
    setEditando(s);
    setAberto(true);
  };

  return (
    <>
      <PageHeader
        titulo="Serviços"
        sub={`${servicos.length} serviços disponíveis para agendamento.`}
        acao={
          <Button className="rounded-full" onClick={() => abrir(null)}>
            <Plus className="mr-1.5 h-4 w-4" /> Novo serviço
          </Button>
        }
      />
      <div className="space-y-3">
        {servicos.map((s) => (
          <div
            key={s.id}
            className="flex flex-wrap items-center gap-4 rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]"
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-display font-semibold">{s.nome}</p>
                <Badge variant="secondary">{s.categoria}</Badge>
              </div>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                <Clock className="h-3.5 w-3.5" /> {s.duracao} min
              </p>
            </div>
            <p className="font-display text-lg font-bold">{brl(s.preco)}</p>
            <div className="flex gap-1">
              <Button size="icon" variant="ghost" aria-label="Editar" onClick={() => abrir(s)}>
                <Pencil className="h-4 w-4" />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                aria-label="Excluir"
                onClick={() => setExcluir(s)}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </div>
        ))}
        {servicos.length === 0 && (
          <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            Nenhum serviço cadastrado.
          </p>
        )}
      </div>

      <FormDialog
        open={aberto}
        onOpenChange={setAberto}
        titulo={editando ? "Editar serviço" : "Novo serviço"}
        onSubmit={(f) => {
          salvarServico({
            id: editando?.id,
            nome: String(f.get("nome") ?? "").trim() || "Novo serviço",
            categoria: String(f.get("categoria") ?? "") || "Geral",
            duracao: Number(f.get("duracao") ?? 30),
            preco: Number(f.get("preco") ?? 0),
          });
          setAberto(false);
          toast.success(editando ? "Serviço atualizado" : "Serviço criado");
        }}
      >
        <Campo label="Nome">
          <Input name="nome" defaultValue={editando?.nome} required />
        </Campo>
        <Campo label="Categoria">
          <Input name="categoria" defaultValue={editando?.categoria ?? "Cabelo"} />
        </Campo>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo label="Duração (min)">
            <Input name="duracao" type="number" min="5" step="5" defaultValue={editando?.duracao ?? 40} />
          </Campo>
          <Campo label="Preço (R$)">
            <Input name="preco" type="number" min="0" step="1" defaultValue={editando?.preco ?? 50} />
          </Campo>
        </div>
      </FormDialog>

      <ConfirmDialog
        open={!!excluir}
        onOpenChange={(v) => !v && setExcluir(null)}
        titulo="Excluir serviço?"
        descricao={`${excluir?.nome} deixa de aparecer no agendamento.`}
        onConfirm={() => {
          if (excluir) removerServico(excluir.id);
          setExcluir(null);
          toast.success("Serviço excluído");
        }}
      />
    </>
  );
}
