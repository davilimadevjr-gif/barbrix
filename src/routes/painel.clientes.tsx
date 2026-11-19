import { createFileRoute } from "@tanstack/react-router";
import { formatarTelefone, telefoneCanonico, telefoneValido, ERRO_TELEFONE } from "@/lib/telefone";
import { useState } from "react";
import { MessageCircle, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/painel/page-header";
import { Campo, ConfirmDialog, FormDialog } from "@/components/painel/form-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { brl, type Cliente } from "@/lib/tipos";
import { useTenant } from "@/lib/tenant";

export const Route = createFileRoute("/painel/clientes")({
  head: () => ({
    meta: [
      { title: "Clientes — Barbrix" },
      {
        name: "description",
        content: "Base de clientes da barbearia com histórico de agendamentos e compras.",
      },
      { property: "og:title", content: "Clientes — Barbrix" },
      { property: "og:description", content: "Histórico de agendamentos e compras por cliente." },
    ],
  }),
  component: Clientes,
});

function Clientes() {
  const { clientes, salvarCliente, removerCliente } = useTenant();
  const [busca, setBusca] = useState("");
  const [editando, setEditando] = useState<Cliente | null>(null);
  const [aberto, setAberto] = useState(false);
  const [excluir, setExcluir] = useState<Cliente | null>(null);

  const lista = clientes.filter(
    (c) =>
      c.nome.toLowerCase().includes(busca.toLowerCase()) ||
      (busca.replace(/\D/g, "") !== "" && c.whatsapp.includes(telefoneCanonico(busca).slice(-8) || busca.replace(/\D/g, ""))),
  );

  const abrir = (c: Cliente | null) => {
    setEditando(c);
    setAberto(true);
  };

  return (
    <>
      <PageHeader
        titulo="Clientes"
        sub={`${clientes.length} clientes cadastrados`}
        acao={
          <Button className="rounded-full" onClick={() => abrir(null)}>
            <Plus className="mr-1.5 h-4 w-4" /> Novo cliente
          </Button>
        }
      />
      <Input
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        placeholder="Buscar por nome ou WhatsApp..."
        className="mb-5 max-w-sm"
      />
      <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-[var(--shadow-soft)]">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-muted/60 text-left text-muted-foreground">
            <tr>
              <th className="px-5 py-3 font-medium">Cliente</th>
              <th className="hidden px-5 py-3 font-medium sm:table-cell">WhatsApp</th>
              <th className="px-5 py-3 font-medium">Visitas</th>
              <th className="hidden px-5 py-3 font-medium md:table-cell">Último corte</th>
              <th className="px-5 py-3 text-right font-medium">Total gasto</th>
              <th />
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {lista.map((c) => (
              <tr key={c.id}>
                <td className="px-5 py-4 font-medium">{c.nome}</td>
                <td className="hidden px-5 py-4 text-muted-foreground sm:table-cell">
                  {formatarTelefone(c.whatsapp)}
                </td>
                <td className="px-5 py-4">{c.visitas}</td>
                <td className="hidden px-5 py-4 text-muted-foreground md:table-cell">
                  {c.ultimo_corte}
                </td>
                <td className="px-5 py-4 text-right">{brl(c.gasto_total)}</td>
                <td className="px-3 py-4">
                  <div className="flex justify-end gap-1">
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Mensagem para ${c.nome}`}
                      asChild
                    >
                      <a
                        href={`https://wa.me/${telefoneCanonico(c.whatsapp)}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <MessageCircle className="h-4 w-4" />
                      </a>
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Editar ${c.nome}`}
                      onClick={() => abrir(c)}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Excluir ${c.nome}`}
                      onClick={() => setExcluir(c)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
            {lista.length === 0 && (
              <tr>
                <td colSpan={6} className="px-5 py-10 text-center text-muted-foreground">
                  Nenhum cliente encontrado.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <FormDialog
        open={aberto}
        onOpenChange={setAberto}
        titulo={editando ? "Editar cliente" : "Novo cliente"}
        onSubmit={async (f) => {
          const zap = String(f.get("whatsapp") ?? "");
          if (zap.trim() && !telefoneValido(zap)) { toast.error(ERRO_TELEFONE); return; }
          try {
          await salvarCliente({
            id: editando?.id,
            nome: String(f.get("nome") ?? "").trim() || "Sem nome",
            whatsapp: zap.trim() ? telefoneCanonico(zap) : "",
            visitas: Number(f.get("visitas") ?? 0),
            ultimo_corte: String(f.get("ultimo_corte") ?? "—"),
            gasto_total: Number(f.get("gasto") ?? 0),
          });
          } catch (e) {
            const code = (e as { code?: string }).code;
            toast.error(code === "23505" ? "Já existe um cliente com esse telefone." : (e as Error).message || "Não foi possível salvar.");
            return;
          }
          setAberto(false);
          toast.success(editando ? "Cliente atualizado" : "Cliente cadastrado");
        }}
      >
        <Campo label="Nome">
          <Input name="nome" defaultValue={editando?.nome} required />
        </Campo>
        <Campo label="WhatsApp">
          <Input
            name="whatsapp"
            defaultValue={formatarTelefone(editando?.whatsapp)}
            placeholder="(85) 99999-0000"
          />
        </Campo>
        <div className="grid gap-4 sm:grid-cols-3">
          <Campo label="Visitas">
            <Input name="visitas" type="number" min="0" defaultValue={editando?.visitas ?? 0} />
          </Campo>
          <Campo label="Último corte">
            <Input name="ultimo_corte" defaultValue={editando?.ultimo_corte ?? ""} placeholder="12/08/2026" />
          </Campo>
          <Campo label="Total gasto (R$)">
            <Input name="gasto" type="number" min="0" defaultValue={editando?.gasto_total ?? 0} />
          </Campo>
        </div>
      </FormDialog>

      <ConfirmDialog
        open={!!excluir}
        onOpenChange={(v) => !v && setExcluir(null)}
        titulo="Excluir cliente?"
        descricao={`O histórico de ${excluir?.nome} será removido da base.`}
        onConfirm={() => {
          if (excluir) removerCliente(excluir.id);
          setExcluir(null);
          toast.success("Cliente excluído");
        }}
      />
    </>
  );
}
