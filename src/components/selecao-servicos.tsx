import { Check, Clock } from "lucide-react";
import { alternarServico, type ItemPedido } from "@/lib/itens";
import { brl, type Servico } from "@/lib/tipos";

const chip = "min-h-10 rounded-full border px-3.5 text-sm transition-colors";
const marcado = (on: boolean) => (on ? "border-brand bg-brand text-brand-foreground" : "border-border bg-card");

/** Lista de serviços com escolha múltipla, variações e adicionais. */
export function SelecaoServicos({
  servicos,
  itens,
  onChange,
  indisponivel,
}: {
  servicos: Servico[];
  itens: ItemPedido[];
  onChange: (itens: ItemPedido[]) => void;
  /** Texto exibido quando o serviço não pode ser feito com o profissional escolhido. */
  indisponivel?: (servicoId: string) => string | null;
}) {
  const categorias = [...new Set(servicos.map((s) => s.categoria.trim() || "Geral"))];
  const trocar = (novo: ItemPedido) => onChange(itens.map((i) => (i.servico_id === novo.servico_id ? novo : i)));
  return (
    <div className="space-y-5">
      {categorias.map((categoria) => (
        <div key={categoria} className="space-y-3">
          {categorias.length > 1 && <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{categoria}</h3>}
          {servicos.filter((s) => (s.categoria.trim() || "Geral") === categoria).map((s) => {
            const item = itens.find((i) => i.servico_id === s.id);
            const aviso = indisponivel?.(s.id);
            return (
              <div key={s.id} className={`rounded-2xl border transition-colors ${item ? "border-brand bg-brand-soft ring-1 ring-brand" : "border-border bg-card"} ${aviso ? "opacity-60" : ""}`}>
                <button type="button" aria-pressed={!!item} onClick={() => onChange(alternarServico(itens, s.id))} className="flex w-full items-center gap-4 p-4 text-left">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{s.nome}</p>
                    {s.descricao && <p className="text-xs text-muted-foreground">{s.descricao}</p>}
                    {!!s.inclui?.length && <p className="text-xs text-muted-foreground">Inclui: {s.inclui.join(", ")}</p>}
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Clock className="h-3 w-3" /> {s.duracao} min{aviso ? ` · ${aviso}` : ""}
                    </p>
                  </div>
                  <span className="font-display font-semibold">{brl(s.preco)}</span>
                  <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border ${item ? "border-brand bg-brand text-brand-foreground" : "border-border"}`}>
                    {item && <Check className="h-3 w-3" />}
                  </span>
                </button>
                {item && (!!s.variacoes?.length || !!s.adicionais?.length) && (
                  <div className="space-y-3 border-t border-border p-4">
                    {!!s.variacoes?.length && (
                      <div role="radiogroup" aria-label={`Opção de ${s.nome}`} className="flex flex-wrap gap-2">
                        {[{ id: null, nome: "Padrão", duracao: s.duracao, preco: s.preco }, ...s.variacoes].map((v) => (
                          <button key={v.id ?? "padrao"} type="button" role="radio" aria-checked={(item.variacao_id ?? null) === v.id}
                            onClick={() => trocar({ ...item, variacao_id: v.id })} className={`${chip} ${marcado((item.variacao_id ?? null) === v.id)}`}>
                            {v.nome} · {v.duracao} min · {brl(v.preco)}
                          </button>
                        ))}
                      </div>
                    )}
                    {!!s.adicionais?.length && (
                      <div className="flex flex-wrap gap-2">
                        {s.adicionais.map((a) => {
                          const on = item.adicionais.includes(a.id);
                          return (
                            <button key={a.id} type="button" aria-pressed={on} className={`${chip} ${marcado(on)}`}
                              onClick={() => trocar({ ...item, adicionais: on ? item.adicionais.filter((x) => x !== a.id) : [...item.adicionais, a.id] })}>
                              + {a.nome} · {brl(a.preco)}{a.duracao ? ` · ${a.duracao} min` : ""}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
