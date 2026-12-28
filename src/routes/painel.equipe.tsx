import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { AlertTriangle, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import { termos } from "@/lib/segmentos";
import { PageHeader } from "@/components/painel/page-header";
import { AcessoDialog } from "@/components/painel/equipe/acesso-dialog";
import { MetasEquipe } from "@/components/painel/equipe/metas";
import { useQueryClient } from "@tanstack/react-query";
import { useSituacao } from "@/lib/assinatura";
import { BotaoUpgrade } from "@/components/painel/aviso-assinatura";
import { Campo, ConfirmDialog, FormDialog } from "@/components/painel/form-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { UploadFoto } from "@/components/painel/upload-foto";
import { useTenant } from "@/lib/tenant";
import type { Barbeiro } from "@/lib/tipos";

export const Route = createFileRoute("/painel/equipe")({
  head: () => ({
    meta: [
      { title: "Equipe — Marrqá" },
      {
        name: "description",
        content: "Gerencie os profissionais da sua equipe, especialidades e horários de trabalho.",
      },
      { property: "og:title", content: "Equipe — Marrqá" },
      { property: "og:description", content: "Profissionais, especialidades e horários." },
    ],
  }),
  component: Equipe,
});

function Equipe() {
  const {
    barbeiros,
    servicos,
    barbeiroServicos,
    barbeiroHorarios,
    salvarBarbeiro,
    removerBarbeiro,
    definirServicosDoBarbeiro,
    barbearia,
  } = useTenant();
  const qc = useQueryClient();
  const { data: situacao } = useSituacao(barbearia.id);
  const maxBarb = situacao?.limites.max_barbeiros ?? null;
  const noLimite = maxBarb !== null && (situacao?.barbeiros_ativos ?? 0) >= maxBarb;
  const [editando, setEditando] = useState<Barbeiro | null>(null);
  const [aberto, setAberto] = useState(false);
  const [excluir, setExcluir] = useState<Barbeiro | null>(null);
  const [faz, setFaz] = useState<string[]>([]);

  const abrir = (b: Barbeiro | null) => {
    setEditando(b);
    // Barbeiro novo: todos os serviços marcados por padrão.
    setFaz(
      b
        ? barbeiroServicos.filter((v) => v.barbeiro_id === b.id).map((v) => v.servico_id)
        : servicos.map((s) => s.id),
    );
    setAberto(true);
  };

  return (
    <>
      <PageHeader
        titulo="Equipe"
        sub={`${barbeiros.length} ${termos(barbearia.segmento).profissionais} na vitrine${maxBarb !== null ? ` · limite do plano: ${maxBarb} ativos` : ""}.`}
        acao={
          noLimite ? (
            <BotaoUpgrade texto="Limite atingido — fazer upgrade para o Pro" />
          ) : (
            <Button className="rounded-full" onClick={() => abrir(null)}>
              <Plus className="mr-1.5 h-4 w-4" /> Adicionar profissional
            </Button>
          )
        }
      />
      {barbeiros.length === 0 && (
        <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          Nenhum profissional cadastrado ainda.
        </p>
      )}
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {barbeiros.map((b) => (
          <div
            key={b.id}
            className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]"
          >
            <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4">
              {b.foto ? (
                <img
                  src={b.foto}
                  alt={b.nome}
                  loading="lazy"
                  width={64}
                  height={64}
                  className="h-16 w-16 shrink-0 rounded-2xl object-cover"
                />
              ) : (
                <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-muted font-display text-xl font-bold">
                  {b.nome.slice(0, 1)}
                </span>
              )}
              <div className="min-w-0">
                <p className="truncate font-display font-semibold">{b.nome}</p>
                <p className="flex items-center gap-1 text-sm text-muted-foreground">
                  <Star className="h-3.5 w-3.5 fill-brand text-brand" /> {Number(b.avaliacao).toFixed(1).replace(".", ",")}
                </p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {b.especialidades.map((e) => (
                <Badge key={e} variant="secondary">
                  {e}
                </Badge>
              ))}
            </div>
            <p className="mt-3 text-sm text-muted-foreground">{b.horarios}</p>
            {!barbeiroHorarios.some((h) => h.barbeiro_id === b.id) && (
              <p className="mt-3 flex items-start gap-1.5 rounded-xl bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Sem expediente — clientes não veem horários com {b.nome}.{" "}
                  <Link to="/painel/horarios" className="underline">
                    Configurar
                  </Link>
                </span>
              </p>
            )}
            <div className="mt-4 flex gap-2">
              <Button variant="outline" className="flex-1 rounded-full" onClick={() => abrir(b)}>
                <Pencil className="mr-1.5 h-4 w-4" /> Editar
              </Button>
              <AcessoDialog barbeiroId={b.id} nome={b.nome} />
              <Button
                size="icon"
                variant="ghost"
                aria-label={`Excluir ${b.nome}`}
                onClick={() => setExcluir(b)}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </div>
        ))}
      </div>

      <MetasEquipe />

      <FormDialog
        open={aberto}
        onOpenChange={setAberto}
        titulo={editando ? "Editar profissional" : "Adicionar profissional"}
        descricao="Esses dados aparecem na página pública do estabelecimento."
        onSubmit={async (f) => {
          const novo = !editando;
          const id = await salvarBarbeiro({
            id: editando?.id,
            nome: String(f.get("nome") ?? "").trim() || "Sem nome",
            foto: String(f.get("foto") ?? ""),
            especialidades: String(f.get("especialidades") ?? "")
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean),
            avaliacao: Number(f.get("avaliacao") ?? 5) || 5,
            horarios: String(f.get("horarios") ?? ""),
            portfolio: editando?.portfolio ?? [],
          }).catch((e: { message?: string }) => {
            toast.error(e?.message || "Não foi possível salvar o profissional");
            return null;
          });
          if (!id) return;
          void qc.invalidateQueries({ queryKey: ["situacao-assinatura"] });
          await definirServicosDoBarbeiro(id, faz).catch(() => toast.error("Não foi possível salvar os serviços"));
          setAberto(false);
          toast.success(
            novo ? "Profissional adicionado com o expediente padrão do estabelecimento" : "Profissional atualizado",
          );
        }}
      >
        <Campo label="Nome">
          <Input name="nome" defaultValue={editando?.nome} required />
        </Campo>
        <div>
          <p className="text-sm font-medium">Serviços que faz</p>
          {!editando && (
            <p className="text-xs text-muted-foreground">
              O expediente padrão da barbearia é copiado para ele; ajuste depois em “Horários”.
            </p>
          )}
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {servicos.map((s) => (
              <label key={s.id} className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={faz.includes(s.id)}
                  onCheckedChange={(c) =>
                    setFaz(c === true ? [...faz, s.id] : faz.filter((x) => x !== s.id))
                  }
                />
                {s.nome}
              </label>
            ))}
          </div>
        </div>
        <UploadFoto
          key={editando?.id ?? "novo-barbeiro"}
          name="foto"
          pasta="barbeiros"
          label="Foto do profissional"
          valor={editando?.foto ?? ""}
        />
        <Campo label="Especialidades (separadas por vírgula)">
          <Input
            name="especialidades"
            defaultValue={editando?.especialidades.join(", ")}
            placeholder="Degradê, Barba"
          />
        </Campo>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo label="Avaliação">
            <Input
              name="avaliacao"
              type="number"
              step="0.1"
              min="0"
              max="5"
              defaultValue={editando?.avaliacao ?? 5}
            />
          </Campo>
          <Campo label="Horários">
            <Input
              name="horarios"
              defaultValue={editando?.horarios ?? "Seg a Sáb · 09h–19h"}
            />
          </Campo>
        </div>
      </FormDialog>

      <ConfirmDialog
        open={!!excluir}
        onOpenChange={(v) => !v && setExcluir(null)}
        titulo="Excluir profissional?"
        descricao={`${excluir?.nome} sai da vitrine pública e da agenda.`}
        onConfirm={() => {
          if (excluir) removerBarbeiro(excluir.id);
          setExcluir(null);
          toast.success("Profissional excluído");
        }}
      />
    </>
  );
}
