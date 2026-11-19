import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/painel/page-header";
import { useSituacao } from "@/lib/assinatura";
import { BotaoUpgrade } from "@/components/painel/aviso-assinatura";
import { Campo, ConfirmDialog, FormDialog } from "@/components/painel/form-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { brl, type Produto } from "@/lib/tipos";
import { UploadFoto } from "@/components/painel/upload-foto";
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
  const { barbearia, produtos, servicos, salvarProduto, removerProduto } = useTenant();
  const { data: situacao } = useSituacao(barbearia.id);
  const comissaoLiberada = situacao?.limites.comissao_automatica ?? false;
  const [editando, setEditando] = useState<Produto | null>(null);
  const [aberto, setAberto] = useState(false);
  const [excluir, setExcluir] = useState<Produto | null>(null);

  const abrir = (p: Produto | null) => {
    setEditando(p);
    setAberto(true);
  };

  return (
    <>
      <PageHeader
        titulo="Produtos"
        sub="Itens vendidos dentro do fluxo de agendamento e na loja."
        acao={
          <Button className="rounded-full" onClick={() => abrir(null)}>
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
            {p.foto ? (
              <img
                src={p.foto}
                alt={p.nome}
                loading="lazy"
                width={600}
                height={400}
                className="h-40 w-full object-cover"
              />
            ) : (
              <div className="flex h-40 w-full items-center justify-center bg-muted text-sm text-muted-foreground">
                sem foto
              </div>
            )}
            <div className="p-5">
              <p className="font-display font-semibold">{p.nome}</p>
              <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{p.descricao}</p>
              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="font-display text-lg font-bold">{brl(p.preco)}</span>
                <Badge variant={p.estoque <= 5 ? "destructive" : "secondary"}>
                  {p.estoque} em estoque
                </Badge>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                Comissão do barbeiro: {p.comissao_barbeiro}%
              </p>
              <div className="mt-4 flex gap-2">
                <Button variant="outline" className="flex-1 rounded-full" onClick={() => abrir(p)}>
                  <Pencil className="mr-1.5 h-4 w-4" /> Editar
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Excluir ${p.nome}`}
                  onClick={() => setExcluir(p)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        ))}
        {produtos.length === 0 && (
          <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground sm:col-span-2 xl:col-span-3">
            Nenhum produto na loja.
          </p>
        )}
      </div>

      <FormDialog
        open={aberto}
        onOpenChange={setAberto}
        titulo={editando ? "Editar produto" : "Novo produto"}
        onSubmit={async (f) => {
          const ok = await salvarProduto({
            id: editando?.id,
            nome: String(f.get("nome") ?? "").trim() || "Novo produto",
            foto: String(f.get("foto") ?? ""),
            descricao: String(f.get("descricao") ?? ""),
            preco: Number(f.get("preco") ?? 0),
            estoque: Number(f.get("estoque") ?? 0),
            comissao_barbeiro: comissaoLiberada ? Number(f.get("comissao") ?? 0) : (editando?.comissao_barbeiro ?? 0),
            servicos_relacionados: f.getAll("servicos").map(String),
          })
            .then(() => true)
            .catch((e: { message?: string }) => {
              toast.error(e?.message || "Não foi possível salvar o produto");
              return false;
            });
          if (!ok) return;
          setAberto(false);
          toast.success(editando ? "Produto atualizado" : "Produto criado");
        }}
      >
        <Campo label="Nome">
          <Input name="nome" defaultValue={editando?.nome} required />
        </Campo>
        <UploadFoto
          key={editando?.id ?? "novo-produto"}
          name="foto"
          pasta="produtos"
          label="Foto do produto"
          formato="larga"
          valor={editando?.foto ?? ""}
        />
        <Campo label="Descrição">
          <Textarea name="descricao" rows={2} defaultValue={editando?.descricao} />
        </Campo>
        <div className="grid gap-4 sm:grid-cols-3">
          <Campo label="Preço (R$)">
            <Input name="preco" type="number" min="0" defaultValue={editando?.preco ?? 49} />
          </Campo>
          <Campo label="Estoque">
            <Input name="estoque" type="number" min="0" defaultValue={editando?.estoque ?? 10} />
          </Campo>
          <Campo label="Comissão (%)">
            {comissaoLiberada ? (
              <Input
                name="comissao"
                type="number"
                min="0"
                max="100"
                defaultValue={editando?.comissao_barbeiro ?? 10}
              />
            ) : (
              <div className="space-y-1">
                <Input disabled value={editando?.comissao_barbeiro ?? 0} readOnly />
                <BotaoUpgrade texto="Recurso Pro — fazer upgrade" />
              </div>
            )}
          </Campo>
        </div>
        <Campo label="Sugerir junto com os serviços">
          <div className="flex flex-wrap gap-3 rounded-xl border border-border p-3">
            {servicos.map((s) => (
              <label key={s.id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="servicos"
                  value={s.id}
                  defaultChecked={editando?.servicos_relacionados.includes(s.id)}
                  className="h-4 w-4 accent-[var(--brand)]"
                />
                {s.nome}
              </label>
            ))}
            {servicos.length === 0 && (
              <span className="text-sm text-muted-foreground">Cadastre serviços antes.</span>
            )}
          </div>
        </Campo>
      </FormDialog>

      <ConfirmDialog
        open={!!excluir}
        onOpenChange={(v) => !v && setExcluir(null)}
        titulo="Excluir produto?"
        descricao={`${excluir?.nome} sai da loja e das sugestões de combo.`}
        onConfirm={() => {
          if (excluir) removerProduto(excluir.id);
          setExcluir(null);
          toast.success("Produto excluído");
        }}
      />
    </>
  );
}
