import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { bancoNovo } from "@/lib/opcoes-servicos";
import { useTenant } from "@/lib/tenant";

interface Regra { id: string; servico_id: string; barbeiro_id: string | null; percentual: number }

/** Percentual por serviço, geral ou de um profissional. Campo vazio segue a regra de cima. */
export function ComissaoPorServico() {
  const { barbearia, barbeiros, servicos } = useTenant();
  const qc = useQueryClient();
  const [quem, setQuem] = useState("");
  const chave = ["comissao-servicos", barbearia.id];
  const q = useQuery({
    queryKey: chave,
    queryFn: async () => {
      const { data, error } = await bancoNovo.from("comissao_servicos").select("id,servico_id,barbeiro_id,percentual").eq("barbearia_id", barbearia.id);
      if (error) throw error;
      return data as Regra[];
    },
  });
  if (q.isPending) return <p className="py-8 text-center text-sm text-muted-foreground">Carregando…</p>;
  if (q.isError) return <p role="alert" className="py-8 text-center text-sm text-muted-foreground">Não foi possível carregar os percentuais.</p>;
  const achar = (servico: string, barbeiro: string | null) => q.data.find((r) => r.servico_id === servico && r.barbeiro_id === barbeiro);

  const salvar = async (servicoId: string, texto: string) => {
    const atual = achar(servicoId, quem || null);
    const valor = texto.trim() === "" ? null : Number(texto.replace(",", "."));
    if (valor === null ? !atual : atual && Number(atual.percentual) === valor) return;
    if (valor !== null && !(valor >= 0 && valor <= 100)) { toast.error("Informe um percentual entre 0 e 100."); return; }
    const t = bancoNovo.from("comissao_servicos");
    const { error } = valor === null ? await t.delete().eq("id", atual!.id)
      : atual ? await t.update({ percentual: valor }).eq("id", atual.id)
      : await t.insert({ barbearia_id: barbearia.id, servico_id: servicoId, barbeiro_id: quem || null, percentual: valor });
    if (error) { toast.error(error.message.includes("Pro") || error.message.includes("assinatura") ? error.message : "Não foi possível salvar."); return; }
    toast.success("Percentual salvo");
    await qc.invalidateQueries({ queryKey: chave });
  };

  return (
    <div className="space-y-3">
      <label className="block text-xs text-muted-foreground">Vale para
        <select value={quem} onChange={(e) => setQuem(e.target.value)} className="mt-1 block h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground">
          <option value="">Toda a equipe</option>
          {barbeiros.map((b) => <option key={b.id} value={b.id}>{b.nome}</option>)}
        </select>
      </label>
      <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
        {servicos.map((s) => {
          const geral = achar(s.id, null);
          const padrao = quem
            ? geral ? `${Number(geral.percentual)}%` : `${Number((barbeiros.find((b) => b.id === quem) as { comissao_percentual?: number } | undefined)?.comissao_percentual ?? 0)}%`
            : "do profissional";
          const regra = achar(s.id, quem || null);
          return (
            <li key={s.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
              <span className="min-w-0 truncate">{s.nome}</span>
              <span className="flex shrink-0 items-center gap-1">
                <Input
                  key={`${quem}-${regra?.percentual ?? ""}`}
                  inputMode="decimal"
                  aria-label={`Comissão de ${s.nome}`}
                  placeholder={padrao}
                  defaultValue={regra ? String(Number(regra.percentual)) : ""}
                  className="w-32 text-right"
                  onBlur={(e) => salvar(s.id, e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                />
                <span className="text-muted-foreground">%</span>
              </span>
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-muted-foreground">Vale a regra mais específica: profissional no serviço, depois o serviço, depois o percentual do profissional. Muda só os próximos atendimentos concluídos.</p>
    </div>
  );
}
