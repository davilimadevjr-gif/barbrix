import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/painel/form-dialog";
import { PageHeader } from "@/components/painel/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { chamarEquipe } from "@/lib/equipe";
import { brl } from "@/lib/tipos";
import { useTenant } from "@/lib/tenant";

export const Route = createFileRoute("/painel/caixa")({
  head: () => ({ meta: [{ title: "Caixa — Marrqá" }] }),
  component: Caixa,
});

interface Resumo { por_forma: Record<string, number>; por_origem: Record<string, number>; total: number; suprimentos: number; sangrias: number; dinheiro_esperado: number; diferenca?: number }
interface Situacao {
  aberto: null | { aberto_em: string; valor_inicial: number; resumo: Resumo; movimentos: { id: string; tipo: string; valor: number; motivo: string; created_at: string }[] };
  historico: { id: string; aberto_em: string; fechado_em: string; valor_contado: number; observacao: string; resumo: Resumo }[];
}
const FORMA: Record<string, string> = { dinheiro: "Dinheiro", pix: "Pix", debito: "Débito", credito: "Crédito", outro: "Outro" };
const ORIGEM: Record<string, string> = { atendimentos: "Atendimentos", loja: "Loja", clube: "Pacotes e assinaturas", cartoes: "Cartões-presente" };
const numero = (v: FormDataEntryValue | null) => Number(String(v ?? "").replace(",", "."));
const cartao = "rounded-2xl border border-border bg-card p-4";

function Caixa() {
  const { barbearia } = useTenant();
  const qc = useQueryClient();
  const chave = ["caixa", barbearia.id];
  const q = useQuery({ queryKey: chave, queryFn: () => chamarEquipe<Situacao>("caixa_situacao", { _barbearia_id: barbearia.id }), refetchInterval: 30_000 });
  const [ocupado, setOcupado] = useState(false);
  const [fechar, setFechar] = useState<{ contado: number; obs: string } | null>(null);
  const quando = (d: string) => new Date(d).toLocaleString("pt-BR", { timeZone: barbearia.fuso, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

  const fazer = async (fn: string, args: object, ok: string) => {
    setOcupado(true);
    try {
      await chamarEquipe(fn, { _barbearia_id: barbearia.id, ...args });
      toast.success(ok);
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível concluir.");
      return false;
    } finally {
      await qc.invalidateQueries({ queryKey: chave });
      setOcupado(false);
    }
  };
  const enviar = (acao: (f: FormData) => Promise<boolean>) => async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (await acao(new FormData(form))) form.reset();
  };

  const aberto = q.data?.aberto;
  return (
    <>
      <PageHeader titulo="Caixa" sub="Abertura, retiradas e fechamento do dia." />
      {q.isPending ? <p className="text-sm text-muted-foreground">Carregando…</p> : q.isError || !q.data ? <p role="alert" className="text-sm text-muted-foreground">Não foi possível carregar o caixa.</p> : (
        <div className="space-y-5">
          {!aberto ? (
            <form className={`${cartao} flex flex-wrap items-end gap-3`} onSubmit={enviar((f) => fazer("caixa_abrir", { _valor: numero(f.get("valor")) }, "Caixa aberto"))}>
              <label className="text-sm font-medium">Dinheiro na gaveta (R$)<Input name="valor" type="number" min="0" step="0.01" required className="mt-1 w-44" /></label>
              <Button type="submit" className="rounded-full" disabled={ocupado}>Abrir caixa</Button>
              <p className="basis-full text-xs text-muted-foreground">Entra no caixa o que for marcado como pago depois da abertura.</p>
            </form>
          ) : (
            <>
              <section className={cartao}>
                <p className="text-xs text-muted-foreground">Aberto em {quando(aberto.aberto_em)} com {brl(Number(aberto.valor_inicial))}</p>
                <p className="mt-2 text-sm text-muted-foreground">Dinheiro que deve estar na gaveta</p>
                <p className="font-display text-3xl font-bold">{brl(Number(aberto.resumo.dinheiro_esperado))}</p>
                <Totais r={aberto.resumo} />
              </section>
              <form className={`${cartao} flex flex-wrap items-end gap-3`} onSubmit={enviar((f) => fazer("caixa_movimentar", { _tipo: f.get("tipo"), _valor: numero(f.get("valor")), _motivo: f.get("motivo") }, "Registrado"))}>
                <label className="text-sm font-medium">Tipo<select name="tipo" className="mt-1 block h-10 rounded-md border border-input bg-background px-3 text-sm"><option value="sangria">Retirada</option><option value="suprimento">Reforço</option></select></label>
                <label className="text-sm font-medium">Valor (R$)<Input name="valor" type="number" min="0.01" step="0.01" required className="mt-1 w-32" /></label>
                <label className="min-w-40 flex-1 text-sm font-medium">Motivo<Input name="motivo" required minLength={2} maxLength={120} className="mt-1" /></label>
                <Button type="submit" variant="outline" className="rounded-full" disabled={ocupado}>Registrar</Button>
                {aberto.movimentos.length > 0 && (
                  <ul className="basis-full divide-y divide-border text-sm">
                    {aberto.movimentos.map((m) => (
                      <li key={m.id} className="flex justify-between gap-3 py-2"><span>{m.motivo} <span className="text-xs text-muted-foreground">{quando(m.created_at)}</span></span><span className="tabular-nums">{m.tipo === "sangria" ? "-" : "+"} {brl(Number(m.valor))}</span></li>
                    ))}
                  </ul>
                )}
              </form>
              <form className={`${cartao} flex flex-wrap items-end gap-3`} onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); setFechar({ contado: numero(f.get("contado")), obs: String(f.get("obs") ?? "") }); }}>
                <label className="text-sm font-medium">Dinheiro contado (R$)<Input name="contado" type="number" min="0" step="0.01" required className="mt-1 w-40" /></label>
                <label className="min-w-40 flex-1 text-sm font-medium">Observação<Input name="obs" maxLength={300} className="mt-1" /></label>
                <Button type="submit" className="rounded-full" disabled={ocupado}>Fechar caixa</Button>
              </form>
            </>
          )}
          <ConfirmDialog open={!!fechar} onOpenChange={(v) => !v && setFechar(null)} titulo="Fechar o caixa?"
            descricao={`Contado ${brl(fechar?.contado ?? 0)}, esperado ${brl(Number(aberto?.resumo.dinheiro_esperado ?? 0))}. Depois de fechado não dá para reabrir.`}
            onConfirm={async () => { const f = fechar!; setFechar(null); await fazer("caixa_fechar", { _contado: f.contado, _observacao: f.obs }, "Caixa fechado"); }} />

          {q.data.historico.length > 0 && (
            <section>
              <h2 className="mb-2 font-display text-lg font-semibold">Fechamentos</h2>
              <ul className="space-y-2">
                {q.data.historico.map((h) => {
                  const d = Number(h.resumo?.diferenca ?? 0);
                  return (
                    <li key={h.id} className={cartao}>
                      <details>
                        <summary className="flex cursor-pointer flex-wrap justify-between gap-2 text-sm">
                          <span>{quando(h.aberto_em)} até {quando(h.fechado_em)}</span>
                          <span className="font-medium">{brl(Number(h.resumo?.total ?? 0))} · {d === 0 ? "conferido" : `${d > 0 ? "sobrou" : "faltou"} ${brl(Math.abs(d))}`}</span>
                        </summary>
                        <Totais r={h.resumo} />
                        {h.observacao && <p className="mt-2 text-sm text-muted-foreground">{h.observacao}</p>}
                      </details>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      )}
    </>
  );
}

function Totais({ r }: { r: Resumo }) {
  const linhas = (dados: Record<string, number>, nomes: Record<string, string>) =>
    Object.entries(dados).map(([k, v]) => <li key={k} className="flex justify-between"><span className="text-muted-foreground">{nomes[k] ?? k}</span><span className="tabular-nums">{brl(Number(v))}</span></li>);
  if (!Number(r.total)) return <p className="mt-3 text-sm text-muted-foreground">Nenhum pagamento neste período.</p>;
  return (
    <div className="mt-3 grid gap-4 text-sm sm:grid-cols-2">
      <ul className="space-y-1" aria-label="Por forma de pagamento">{linhas(r.por_forma, FORMA)}<li className="flex justify-between border-t border-border pt-1 font-medium"><span>Total recebido</span><span>{brl(Number(r.total))}</span></li></ul>
      <ul className="space-y-1" aria-label="Por origem">{linhas(r.por_origem, ORIGEM)}</ul>
    </div>
  );
}
