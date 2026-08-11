import { createFileRoute } from "@tanstack/react-router";
import { Clock, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/painel/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { brl } from "@/lib/mock-data";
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
  const { servicos } = useTenant();
  return (
    <>
      <PageHeader
        titulo="Serviços"
        sub="O que sua barbearia oferece."
        acao={
          <Button className="rounded-full" onClick={() => toast.success("Serviço criado (mock)")}>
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
              <div className="flex items-center gap-2">
                <p className="font-display font-semibold">{s.nome}</p>
                <Badge variant="secondary">{s.categoria}</Badge>
              </div>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                <Clock className="h-3.5 w-3.5" /> {s.duracao} min
              </p>
            </div>
            <p className="font-display text-lg font-bold">{brl(s.preco)}</p>
            <div className="flex gap-1">
              <Button size="icon" variant="ghost" aria-label="Editar" onClick={() => toast("Editar (mock)")}>
                <Pencil className="h-4 w-4" />
              </Button>
              <Button size="icon" variant="ghost" aria-label="Excluir" onClick={() => toast("Excluído (mock)")}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}