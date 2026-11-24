import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { AlertTriangle, Clock, Pencil, Plus, Trash2 } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import { PageHeader } from "@/components/painel/page-header";
import { Campo, ConfirmDialog, FormDialog } from "@/components/painel/form-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { brl, type Servico } from "@/lib/tipos";
import { useTenant } from "@/lib/tenant";

export const Route = createFileRoute("/painel/servicos")({
  head: () => ({
    meta: [
      { title: "Serviços — Barbrix" },
      {
        name: "description",
        content: "Cadastre e edite serviços do estabelecimento com preço, duração e categoria.",
      },
      { property: "og:title", content: "Serviços — Barbrix" },
      { property: "og:description", content: "Preço, duração e categoria dos serviços." },
    ],
  }),
  component: Servicos,
});

function Servicos() {
  const { servicos, barbeiros, barbeiroServicos, salvarServico, removerServico, definirBarbeirosDoServico } =
    useTenant();
  const [editando, setEditando] = useState<Servico | null>(null);
  const [aberto, setAberto] = useState(false);
  const [excluir, setExcluir] = useState<Servico | null>(null);
  const [vinculos, setVinculos] = useState<Record<string, { on: boolean; preco: string }>>({});

  const abrir = (s: Servico | null) => {
    setEditando(s);
    // Serviço novo: todos os barbeiros marcados por padrão.
    setVinculos(
      Object.fromEntries(
        barbeiros.map((b) => {
          const v = s && barbeiroServicos.find((x) => x.servico_id === s.id && x.barbeiro_id === b.id);
          return [b.id, { on: s ? !!v : true, preco: v && v.preco != null ? String(v.preco) : "" }];
        }),
      ),
    );
    setAberto(true);
  };
  const qtdBarbeiros = (id: string) => barbeiroServicos.filter((v) => v.servico_id === id).length;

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
                {s.margem_min ? ` + ${s.margem_min} min de limpeza` : ""} · {qtdBarbeiros(s.id)}{" "}
                {qtdBarbeiros(s.id) === 1 ? "barbeiro" : "barbeiros"}
              </p>
              {qtdBarbeiros(s.id) === 0 && (
                <p className="mt-2 flex items-center gap-1.5 rounded-xl bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">
                  <AlertTriangle className="h-4 w-4" /> Nenhum profissional faz este serviço — clientes não verão
                  horários. Edite para escolher.
                </p>
              )}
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
        onSubmit={async (f) => {
          try {
            const id = await salvarServico({
              id: editando?.id,
              nome: String(f.get("nome") ?? "").trim() || "Novo serviço",
              categoria: String(f.get("categoria") ?? "") || "Geral",
              duracao: Math.max(5, Number(f.get("duracao") ?? 30)),
              margem_min: Math.max(0, Number(f.get("margem") ?? 0)),
              preco: Number(f.get("preco") ?? 0),
            });
            await definirBarbeirosDoServico(
              id,
              Object.entries(vinculos)
                .filter(([, v]) => v.on)
                .map(([barbeiro_id, v]) => ({
                  barbeiro_id,
                  preco: v.preco.trim() === "" ? null : Math.max(0, Number(v.preco)),
                })),
            );
            setAberto(false);
            toast.success(editando ? "Serviço atualizado" : "Serviço criado");
          } catch {
            toast.error("Não foi possível salvar o serviço");
          }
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
          <Campo label="Limpeza após (min)">
            <Input name="margem" type="number" min="0" max="120" step="5" defaultValue={editando?.margem_min ?? 0} />
          </Campo>
          <Campo label="Preço (R$)">
            <Input name="preco" type="number" min="0" step="1" defaultValue={editando?.preco ?? 50} />
          </Campo>
        </div>
        <div>
          <p className="text-sm font-medium">Quem faz este serviço</p>
          <p className="text-xs text-muted-foreground">Preço próprio é opcional; em branco usa o preço do serviço.</p>
          {barbeiros.length === 0 && (
            <p className="mt-2 text-sm text-muted-foreground">Cadastre profissionais em “Equipe”.</p>
          )}
          <div className="mt-2 space-y-2">
            {barbeiros.map((b) => {
              const v = vinculos[b.id] ?? { on: false, preco: "" };
              return (
                <div key={b.id} className="flex items-center gap-3">
                  <label className="flex flex-1 items-center gap-2 text-sm">
                    <Checkbox
                      checked={v.on}
                      onCheckedChange={(c) => setVinculos({ ...vinculos, [b.id]: { ...v, on: c === true } })}
                    />
                    {b.nome}
                  </label>
                  <Input
                    className="h-9 w-28"
                    type="number"
                    min="0"
                    placeholder="R$ próprio"
                    disabled={!v.on}
                    value={v.preco}
                    onChange={(e) => setVinculos({ ...vinculos, [b.id]: { ...v, preco: e.target.value } })}
                  />
                </div>
              );
            })}
          </div>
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
