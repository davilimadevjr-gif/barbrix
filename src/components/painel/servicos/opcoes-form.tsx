import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { bancoNovo, type OpcoesServicos } from "@/lib/opcoes-servicos";
import { brl, type Servico } from "@/lib/tipos";

export interface OpcoesForm {
  variacoes: { id: string | null; nome: string; duracao: string; preco: string }[];
  adicionais: string[];
  inclui: string[];
}

export const opcoesDe = (servicoId: string | null, o: OpcoesServicos): OpcoesForm => ({
  variacoes: o.variacoes.filter((v) => v.servico_id === servicoId).map((v) => ({ id: v.id, nome: v.nome, duracao: String(v.duracao), preco: String(v.preco) })),
  adicionais: o.ligacoes.filter((l) => l.servico_id === servicoId).map((l) => l.adicional_id),
  inclui: o.combos.filter((c) => c.combo_id === servicoId).map((c) => c.servico_id),
});

export async function salvarOpcoes(servicoId: string, v: OpcoesForm) {
  const { error } = await bancoNovo.rpc("salvar_opcoes_servico", {
    _servico_id: servicoId,
    _variacoes: v.variacoes.filter((x) => x.nome.trim()).map((x) => ({ id: x.id, nome: x.nome.trim(), duracao: Math.max(5, Number(x.duracao) || 30), preco: Math.max(0, Number(x.preco) || 0) })),
    _adicionais: v.adicionais,
    _inclui: v.inclui,
  });
  if (error) throw new Error(error.message);
}

export function CamposOpcoes({
  barbeariaId,
  servicoId,
  servicos,
  opcoes,
  valor,
  onChange,
  recarregar,
}: {
  barbeariaId: string;
  servicoId: string | null;
  servicos: Servico[];
  opcoes: OpcoesServicos;
  valor: OpcoesForm;
  onChange: (v: OpcoesForm) => void;
  recarregar: () => void;
}) {
  const [novo, setNovo] = useState({ nome: "", preco: "", duracao: "" });
  const alternar = (lista: string[], id: string, on: boolean) => (on ? [...lista, id] : lista.filter((x) => x !== id));
  const mudar = (i: number, campo: "nome" | "duracao" | "preco", texto: string) =>
    onChange({ ...valor, variacoes: valor.variacoes.map((v, n) => (n === i ? { ...v, [campo]: texto } : v)) });

  const criarAdicional = async () => {
    if (!novo.nome.trim()) return void toast.error("Informe o nome do adicional.");
    const { data, error } = await bancoNovo
      .from("adicionais")
      .insert({ barbearia_id: barbeariaId, nome: novo.nome.trim(), preco: Math.max(0, Number(novo.preco) || 0), duracao: Math.max(0, Number(novo.duracao) || 0) })
      .select("id")
      .single();
    if (error) return void toast.error("Não foi possível criar o adicional.");
    setNovo({ nome: "", preco: "", duracao: "" });
    onChange({ ...valor, adicionais: [...valor.adicionais, data.id] });
    recarregar();
  };

  return (
    <>
      <div>
        <p className="text-sm font-medium">Variações</p>
        <p className="text-xs text-muted-foreground">Ex.: cabelo longo. O cliente escolhe entre o padrão acima e estas opções.</p>
        <div className="mt-2 space-y-2">
          {valor.variacoes.map((v, i) => (
            <div key={v.id ?? i} className="flex items-center gap-2">
              <Input className="h-9 min-w-0 flex-1" placeholder="Nome" aria-label="Nome da variação" value={v.nome} maxLength={60} onChange={(e) => mudar(i, "nome", e.target.value)} />
              <Input className="h-9 w-20" type="number" min="5" step="5" placeholder="min" aria-label="Duração em minutos" value={v.duracao} onChange={(e) => mudar(i, "duracao", e.target.value)} />
              <Input className="h-9 w-20" type="number" min="0" placeholder="R$" aria-label="Preço" value={v.preco} onChange={(e) => mudar(i, "preco", e.target.value)} />
              <Button type="button" size="icon" variant="ghost" aria-label="Remover variação" onClick={() => onChange({ ...valor, variacoes: valor.variacoes.filter((_, n) => n !== i) })}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
          <Button type="button" size="sm" variant="outline" onClick={() => onChange({ ...valor, variacoes: [...valor.variacoes, { id: null, nome: "", duracao: "", preco: "" }] })}>
            <Plus className="mr-1 h-4 w-4" /> Adicionar variação
          </Button>
        </div>
      </div>

      <div>
        <p className="text-sm font-medium">Adicionais oferecidos</p>
        <div className="mt-2 space-y-2">
          {opcoes.adicionais.filter((a) => a.ativo).map((a) => (
            <label key={a.id} className="flex items-center gap-2 text-sm">
              <Checkbox checked={valor.adicionais.includes(a.id)} onCheckedChange={(c) => onChange({ ...valor, adicionais: alternar(valor.adicionais, a.id, c === true) })} />
              {a.nome} <span className="text-muted-foreground">· {brl(a.preco)} · {a.duracao} min</span>
            </label>
          ))}
          <div className="flex items-center gap-2">
            <Input className="h-9 min-w-0 flex-1" placeholder="Novo adicional" aria-label="Nome do novo adicional" value={novo.nome} maxLength={60} onChange={(e) => setNovo({ ...novo, nome: e.target.value })} />
            <Input className="h-9 w-20" type="number" min="0" step="5" placeholder="min" aria-label="Minutos do adicional" value={novo.duracao} onChange={(e) => setNovo({ ...novo, duracao: e.target.value })} />
            <Input className="h-9 w-20" type="number" min="0" placeholder="R$" aria-label="Preço do adicional" value={novo.preco} onChange={(e) => setNovo({ ...novo, preco: e.target.value })} />
            <Button type="button" size="sm" variant="outline" onClick={() => void criarAdicional()}>Criar</Button>
          </div>
        </div>
      </div>

      {servicos.length > (servicoId ? 1 : 0) && (
        <div>
          <p className="text-sm font-medium">É um combo? Marque o que ele inclui</p>
          <p className="text-xs text-muted-foreground">O combo usa o preço e a duração informados acima.</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {servicos.filter((s) => s.id !== servicoId).map((s) => (
              <label key={s.id} className="flex items-center gap-2 text-sm">
                <Checkbox checked={valor.inclui.includes(s.id)} onCheckedChange={(c) => onChange({ ...valor, inclui: alternar(valor.inclui, s.id, c === true) })} />
                {s.nome}
              </label>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
