import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { bancoNovo } from "@/lib/opcoes-servicos";
import { useTenant } from "@/lib/tenant";

/** Lista de uma tabela do estabelecimento (o banco só entrega a do próprio dono). */
export function useLista<T>(tabela: string, ordem: string) {
  const { barbearia } = useTenant();
  const qc = useQueryClient();
  const chave = ["marketing", tabela, barbearia.id];
  const q = useQuery({
    queryKey: chave,
    queryFn: async () => {
      const { data, error } = await bancoNovo.from(tabela).select("*").eq("barbearia_id", barbearia.id).order(ordem, { ascending: false }).limit(100);
      if (error) throw error;
      return data as T[];
    },
  });
  return { ...q, recarregar: () => qc.invalidateQueries({ queryKey: chave }) };
}

/** Mostra a mensagem do banco quando ela é para o usuário; devolve true se deu certo. */
export function conferir(error: { message: string; code?: string } | null) {
  if (!error) return true;
  if (error.message.includes("duplicate")) toast.error("Já existe um com esse código.");
  else toast.error(error.message.includes("assinatura") ? error.message : "Não foi possível salvar. Confira os campos.");
  return false;
}

export function Estado({ q, vazio }: { q: { isPending: boolean; isError: boolean; data?: unknown[] | null | undefined }; vazio: string }) {
  if (q.isPending) return <p className="py-8 text-center text-sm text-muted-foreground">Carregando…</p>;
  if (q.isError) return <p role="alert" className="py-8 text-center text-sm text-muted-foreground">Não foi possível carregar.</p>;
  if (!q.data?.length) return <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">{vazio}</p>;
  return null;
}
