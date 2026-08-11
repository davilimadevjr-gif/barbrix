import { createFileRoute } from "@tanstack/react-router";
import { Pencil, Plus, Star } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/painel/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useTenant } from "@/lib/tenant";

export const Route = createFileRoute("/painel/equipe")({
  head: () => ({
    meta: [
      { title: "Equipe — Barbrix" },
      {
        name: "description",
        content: "Gerencie os barbeiros da sua equipe, especialidades e horários de trabalho.",
      },
      { property: "og:title", content: "Equipe — Barbrix" },
      { property: "og:description", content: "Barbeiros, especialidades e horários." },
    ],
  }),
  component: Equipe,
});

function Equipe() {
  const { barbeiros } = useTenant();
  return (
    <>
      <PageHeader
        titulo="Equipe"
        sub="Cada barbeiro aparece na vitrine da página pública."
        acao={
          <Button className="rounded-full" onClick={() => toast.success("Barbeiro adicionado (mock)")}>
            <Plus className="mr-1.5 h-4 w-4" /> Adicionar barbeiro
          </Button>
        }
      />
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {barbeiros.map((b) => (
          <div
            key={b.id}
            className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]"
          >
            <div className="flex items-center gap-4">
              <img
                src={b.foto}
                alt={b.nome}
                loading="lazy"
                width={64}
                height={64}
                className="h-16 w-16 rounded-2xl object-cover"
              />
              <div className="min-w-0">
                <p className="truncate font-display font-semibold">{b.nome}</p>
                <p className="flex items-center gap-1 text-sm text-muted-foreground">
                  <Star className="h-3.5 w-3.5 fill-brand text-brand" /> {b.avaliacao}
                </p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {b.especialidades.map((e) => (
                <Badge key={e} variant="secondary">{e}</Badge>
              ))}
            </div>
            <p className="mt-3 text-sm text-muted-foreground">{b.horarios}</p>
            <Button
              variant="outline"
              className="mt-4 w-full rounded-full"
              onClick={() => toast("Editar barbeiro (mock)")}
            >
              <Pencil className="mr-1.5 h-4 w-4" /> Editar
            </Button>
          </div>
        ))}
      </div>
    </>
  );
}