import { createFileRoute } from "@tanstack/react-router";
import { Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/painel/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { brl } from "@/lib/mock-data";
import { useTenant } from "@/lib/tenant";

export const Route = createFileRoute("/painel/produtos")({
  head: () => ({
    meta: [
      { title: "Produtos — Barbrix" },
      {
        name: "description",
        content: "Gerencie a loja da barbearia: preço, estoque e comissão do barbeiro.",
      },
      { property: "og:title", content: "Produtos — Barbrix" },
      { property: "og:description", content: "Preço, estoque e comissão por produto." },
    ],
  }),
  component: Produtos,
});

function Produtos() {
  const { produtos } = useTenant();
  return (
    <>
      <PageHeader
        titulo="Produtos"
        sub="Itens vendidos dentro do fluxo de agendamento."
        acao={
          <Button className="rounded-full" onClick={() => toast.success("Produto criado (mock)")}>
            <Plus className="mr-1.5 h-4 w-4" /> Novo produto
          </Button>
        }
      />
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {produtos.map((p) => (
          <div
            key={p.id}
            className="overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-soft)]"
          >
            <img
              src={p.foto}
              alt={p.nome}
              loading="lazy"
              width={600}
              height={400}
              className="h-40 w-full object-cover"
            />
            <div className="p-5">
              <p className="font-display font-semibold">{p.nome}</p>
              <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{p.descricao}</p>
              <div className="mt-3 flex items-center justify-between">
                <span className="font-display text-lg font-bold">{brl(p.preco)}</span>
                <Badge variant={p.estoque <= 5 ? "destructive" : "secondary"}>
                  {p.estoque} em estoque
                </Badge>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                Comissão do barbeiro: {p.comissao_barbeiro}%
              </p>
              <Button
                variant="outline"
                className="mt-4 w-full rounded-full"
                onClick={() => toast("Editar produto (mock)")}
              >
                <Pencil className="mr-1.5 h-4 w-4" /> Editar
              </Button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}