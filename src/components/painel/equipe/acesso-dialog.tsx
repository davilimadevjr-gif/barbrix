import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { chamarEquipe } from "@/lib/equipe";
import { bancoNovo } from "@/lib/opcoes-servicos";

interface Acesso {
  barbeiro_id: string;
  aceito_em: string | null;
  convite_expira: string | null;
  ver_agenda_equipe: boolean;
  ver_contato_cliente: boolean;
  alterar_status: boolean;
  ver_ganhos: boolean;
}

const PERMISSOES = [
  ["alterar_status", "Confirmar, concluir e cancelar os próprios atendimentos"],
  ["ver_ganhos", "Ver os próprios ganhos e comissões"],
  ["ver_contato_cliente", "Ver o WhatsApp dos próprios clientes"],
  ["ver_agenda_equipe", "Ver os horários ocupados dos colegas"],
] as const;

export function AcessoDialog({ barbeiroId, nome }: { barbeiroId: string; nome: string }) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <Button size="icon" variant="ghost" aria-label={`Acesso de ${nome}`} title="Acesso ao sistema" onClick={() => setAberto(true)}>
        <KeyRound className="h-4 w-4" />
      </Button>
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display">Acesso de {nome}</DialogTitle>
            <DialogDescription>O profissional entra com a própria conta e vê só o que você liberar.</DialogDescription>
          </DialogHeader>
          {aberto && <Conteudo barbeiroId={barbeiroId} />}
        </DialogContent>
      </Dialog>
    </>
  );
}

function Conteudo({ barbeiroId }: { barbeiroId: string }) {
  const qc = useQueryClient();
  const [link, setLink] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const chave = ["equipe-acesso", barbeiroId];
  const q = useQuery({
    queryKey: chave,
    queryFn: async () => {
      const { data, error } = await bancoNovo.from("equipe_acessos").select("barbeiro_id,aceito_em,convite_expira,ver_agenda_equipe,ver_contato_cliente,alterar_status,ver_ganhos").eq("barbeiro_id", barbeiroId).maybeSingle();
      if (error) throw error;
      return data as Acesso | null;
    },
  });
  const fazer = async (f: () => Promise<unknown>) => {
    setOcupado(true);
    try {
      await f();
      await qc.invalidateQueries({ queryKey: chave });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível concluir.");
    } finally {
      setOcupado(false);
    }
  };
  const convidar = () => fazer(async () => {
    const r = await chamarEquipe<{ codigo: string }>("equipe_convidar", { _barbeiro_id: barbeiroId });
    setLink(`${window.location.origin}/equipe#convite=${r.codigo}`);
  });
  const mudar = (a: Acesso, campo: (typeof PERMISSOES)[number][0], valor: boolean) => {
    const n = { ...a, [campo]: valor };
    return fazer(() => chamarEquipe("equipe_permissoes", { _barbeiro_id: barbeiroId, _ver_agenda: n.ver_agenda_equipe, _ver_contato: n.ver_contato_cliente, _alterar_status: n.alterar_status, _ver_ganhos: n.ver_ganhos }));
  };

  if (q.isPending) return <p className="text-sm text-muted-foreground">Carregando…</p>;
  if (q.isError) return <p role="alert" className="text-sm text-muted-foreground">Não foi possível carregar o acesso.</p>;
  const a = q.data;
  return (
    <div className="space-y-4">
      <p className="text-sm">
        {!a ? "Sem acesso." : a.aceito_em ? "Conta ligada." : `Convite aguardando, vale até ${new Date(a.convite_expira!).toLocaleDateString("pt-BR")}.`}
      </p>
      {link && (
        <div className="space-y-1.5 rounded-xl bg-muted p-3">
          <p className="break-all text-xs">{link}</p>
          <Button size="sm" variant="outline" className="rounded-full" onClick={async () => { try { await navigator.clipboard.writeText(link); toast.success("Link copiado"); } catch { toast.error("Copie o link manualmente."); } }}>
            <Copy className="mr-1.5 h-4 w-4" /> Copiar link
          </Button>
          <p className="text-xs text-muted-foreground">Envie só para o profissional. O link não aparece de novo e vale uma vez, por 7 dias.</p>
        </div>
      )}
      {a && (
        <fieldset className="space-y-2" disabled={ocupado}>
          <legend className="mb-1 text-sm font-medium">Pode</legend>
          {PERMISSOES.map(([campo, rotulo]) => (
            <label key={campo} className="flex items-center gap-2 text-sm">
              <Checkbox checked={a[campo]} onCheckedChange={(c) => mudar(a, campo, c === true)} />
              {rotulo}
            </label>
          ))}
        </fieldset>
      )}
      <div className="flex flex-wrap gap-2">
        <Button className="rounded-full" disabled={ocupado} onClick={convidar}>{a ? "Gerar novo link" : "Gerar link de convite"}</Button>
        {a && (
          <Button variant="outline" className="rounded-full" disabled={ocupado} onClick={() => fazer(async () => { await chamarEquipe("equipe_remover", { _barbeiro_id: barbeiroId }); setLink(""); toast.success("Acesso removido"); })}>
            Remover acesso
          </Button>
        )}
      </div>
      {a?.aceito_em && <p className="text-xs text-muted-foreground">Gerar um novo link desliga a conta atual.</p>}
    </div>
  );
}
