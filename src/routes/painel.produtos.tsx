import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Coins, Package, Pencil, Plus, Trash2, TrendingUp, Trophy, UserRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { lucroEstoque, somarEstoque } from "@/lib/produtos-lucro";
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
import { PedidosLoja } from "@/components/painel/pedidos-loja";

export const Route = createFileRoute("/painel/produtos")({
  head: () => ({
    meta: [
      { title: "Produtos — Operah" },
      {
        name: "description",
        content: "Gerencie a loja do estabelecimento: preço, estoque e comissão do profissional.",
      },
      { property: "og:title", content: "Produtos — Operah" },
      { property: "og:description", content: "Preço, estoque e comissão por produto." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Produtos,
});

function Produtos() {
  const { barbearia, produtos, servicos, barbeiros, salvarProduto, removerProduto, recarregar } = useTenant();
  const totais = somarEstoque(produtos.map((p) => ({ preco_custo: Number(p.preco_custo ?? 0), preco: Number(p.preco), estoque: p.estoque })));
  const { data: situacao } = useSituacao(barbearia.id);
  const comissaoLiberada = situacao?.limites.comissao_automatica ?? false;
  const [editando, setEditando] = useState<Produto | null>(null);
  const [aberto, setAberto] = useState(false);
  const [excluir, setExcluir] = useState<Produto | null>(null);

  const [calc, setCalc] = useState({ custo: 0, venda: 49, estoque: 10 });
  const abrir = (p: Produto | null) => {
    setEditando(p);
    setCalc({ custo: Number(p?.preco_custo ?? 0), venda: Number(p?.preco ?? 49), estoque: p?.estoque ?? 10 });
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
      <PedidosLoja barbeariaId={barbearia.id} aoMudar={() => void recarregar()} />
      <section aria-label="Potencial do estoque" className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Resumo icone={Package} titulo="Unidades em estoque" valor={String(totais.unidades)} />
        <Resumo icone={Coins} titulo="Investimento em estoque" valor={brl(totais.investimento)} />
        <Resumo icone={TrendingUp} titulo="Valor potencial de venda" valor={brl(totais.valorPotencial)} />
        <Resumo icone={Trophy} titulo="Lucro potencial" valor={brl(totais.lucroPotencial)} destaque nota="Se todo o estoque for vendido — ainda não é lucro realizado." />
      </section>
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {produtos.map((p) => {
          const l = lucroEstoque(Number(p.preco_custo ?? 0), Number(p.preco), p.estoque);
          const resp = barbeiros.find((b) => b.id === p.barbeiro_responsavel_id);
          return (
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
              <dl className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-muted/60 p-3 text-center text-xs">
                <div><dt className="text-muted-foreground">Custo</dt><dd className="font-semibold">{brl(Number(p.preco_custo ?? 0))}</dd></div>
                <div><dt className="text-muted-foreground">Lucro/un.</dt><dd className={`font-semibold ${l.lucroUnitario < 0 ? "text-destructive" : ""}`}>{brl(l.lucroUnitario)}</dd></div>
                <div><dt className="text-muted-foreground">Margem</dt><dd className="font-semibold">{l.margem}%</dd></div>
              </dl>
              <div className="mt-2 flex items-center justify-between rounded-xl border border-[var(--brand)]/40 px-3 py-2 text-sm">
                <span className="text-muted-foreground">Lucro potencial do estoque</span>
                <span className="font-display font-bold text-[var(--brand)]">{brl(l.lucroPotencial)}</span>
              </div>
              <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
                <UserRound className="h-3.5 w-3.5" /> {resp ? `Responsável: ${resp.nome}` : "Sem profissional responsável"} · Comissão {p.comissao_barbeiro}%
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
          );
        })}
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
          let promocao: ReturnType<typeof promocaoDoForm>;
          try { promocao = promocaoDoForm(f, Number(f.get("preco") ?? 0)); }
          catch (e) { toast.error(e instanceof Error ? e.message : "Promoção inválida"); return; }
          const ok = await salvarProduto({
            id: editando?.id,
            nome: String(f.get("nome") ?? "").trim() || "Novo produto",
            foto: String(f.get("foto") ?? ""),
            descricao: String(f.get("descricao") ?? ""),
            preco: Number(f.get("preco") ?? 0),
            preco_custo: Number(f.get("preco_custo") ?? 0),
            barbeiro_responsavel_id: String(f.get("responsavel") || "") || null,
            estoque: Number(f.get("estoque") ?? 0),
            comissao_barbeiro: comissaoLiberada ? Number(f.get("comissao") ?? 0) : (editando?.comissao_barbeiro ?? 0),
            servicos_relacionados: f.getAll("servicos").map(String),
            categoria: String(f.get("categoria") ?? "").trim().slice(0, 40),
            fotos: [0, 1, 2, 3, 4].map((i) => String(f.get(`foto_extra_${i}`) ?? "")).filter(Boolean),
            ...promocao,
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
        <Campo label="Fotos extras (até 5)">
          <div className="grid min-w-0 grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3">
            {[0, 1, 2, 3, 4].map((i) => (
              <UploadFoto key={`${editando?.id ?? "novo"}-${i}`} name={`foto_extra_${i}`} pasta="produtos" label={`Foto ${i + 2}`} compacto valor={editando?.fotos?.[i] ?? ""} />
            ))}
          </div>
        </Campo>
        <Campo label="Descrição">
          <Textarea name="descricao" rows={3} defaultValue={editando?.descricao} />
        </Campo>
        <Campo label="Categoria">
          <Input name="categoria" list="categorias-produto" maxLength={40} placeholder="Ex.: Cabelo, Barba, Kits" defaultValue={editando?.categoria ?? ""} />
          <datalist id="categorias-produto">
            {[...new Set(produtos.map((p) => p.categoria).filter(Boolean))].map((c) => <option key={c} value={c} />)}
          </datalist>
        </Campo>
        <div className="grid gap-4 sm:grid-cols-3">
          <Campo label="Preço de custo (R$)">
            <Input name="preco_custo" type="number" min="0" step="0.01" value={calc.custo} onChange={(e) => setCalc({ ...calc, custo: Number(e.target.value) })} />
          </Campo>
          <Campo label="Preço de venda (R$)">
            <Input name="preco" type="number" min="0" step="0.01" value={calc.venda} onChange={(e) => setCalc({ ...calc, venda: Number(e.target.value) })} />
          </Campo>
          <Campo label="Estoque (un.)">
            <Input name="estoque" type="number" min="0" step="1" value={calc.estoque} onChange={(e) => setCalc({ ...calc, estoque: Math.max(0, Number(e.target.value)) })} />
          </Campo>
        </div>
        <PreviaLucro custo={calc.custo} venda={calc.venda} estoque={calc.estoque} />
        <CamposPromocao key={editando?.id ?? "novo-promo"} produto={editando} venda={calc.venda} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo label="Profissional responsável">
            <select name="responsavel" defaultValue={editando?.barbeiro_responsavel_id ?? ""} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
              <option value="">Nenhum</option>
              {barbeiros.map((b) => <option key={b.id} value={b.id}>{b.nome}</option>)}
            </select>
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
      <RelatorioProdutos barbeariaId={barbearia.id} />
    </>
  );
}

function Resumo({ icone: I, titulo, valor, destaque, nota }: { icone: typeof Package; titulo: string; valor: string; destaque?: boolean; nota?: string }) {
  return (
    <div className={`rounded-2xl border p-4 shadow-[var(--shadow-soft)] ${destaque ? "border-[var(--brand)] bg-[var(--brand)]/10" : "border-border bg-card"}`}>
      <p className="flex items-center gap-2 text-xs text-muted-foreground"><I className="h-4 w-4" /> {titulo}</p>
      <p className={`mt-1 font-display text-2xl font-bold ${destaque ? "text-[var(--brand)]" : ""}`}>{valor}</p>
      {nota && <p className="mt-1 text-xs text-muted-foreground">{nota}</p>}
    </div>
  );
}

function PreviaLucro({ custo, venda, estoque }: { custo: number; venda: number; estoque: number }) {
  const l = lucroEstoque(custo, venda, estoque);
  return (
    <div className="rounded-xl border border-border bg-muted/50 p-3 text-sm">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div><p className="text-xs text-muted-foreground">Lucro/un.</p><p className={`font-semibold ${l.lucroUnitario < 0 ? "text-destructive" : ""}`}>{brl(l.lucroUnitario)} <span className="text-xs text-muted-foreground">({l.margem}%)</span></p></div>
        <div><p className="text-xs text-muted-foreground">Investimento</p><p className="font-semibold">{brl(l.investimento)}</p></div>
        <div><p className="text-xs text-muted-foreground">Valor de venda</p><p className="font-semibold">{brl(l.valorPotencial)}</p></div>
        <div><p className="text-xs text-muted-foreground">Lucro potencial</p><p className="font-display font-bold text-[var(--brand)]">{brl(l.lucroPotencial)}</p></div>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Potencial considerando a venda de todo o estoque, não é lucro já realizado.</p>
    </div>
  );
}

interface RelProd {
  bloqueado?: boolean; quantidade: number; vendas: number; faturamento: number; custo: number; lucro: number;
  por_produto: { id: string | null; nome: string; quantidade: number; faturamento: number; lucro: number; margem: number }[];
  por_barbeiro: { id: string | null; nome: string; vendas: number; quantidade: number; faturamento: number; lucro: number }[];
}
const hoje = () => new Date().toLocaleDateString("en-CA");
const diasAtras = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toLocaleDateString("en-CA"); };

function RelatorioProdutos({ barbeariaId }: { barbeariaId: string }) {
  const [dias, setDias] = useState(30);
  const { data: rel, isPending } = useQuery({
    queryKey: ["rel-produtos", barbeariaId, dias],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("produtos_relatorio", { _barbearia_id: barbeariaId, _inicio: diasAtras(dias - 1), _fim: hoje() });
      if (error) throw error;
      return data as unknown as RelProd | null;
    },
  });
  const maisVendidos = [...(rel?.por_produto ?? [])].slice(0, 5);
  const maioresMargens = [...(rel?.por_produto ?? [])].sort((a, b) => b.margem - a.margem).slice(0, 5);
  const maxBarb = Math.max(1, ...(rel?.por_barbeiro ?? []).map((b) => Number(b.lucro)));
  return (
    <section className="mt-10" aria-label="Vendas realizadas">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold">Vendas realizadas</h2>
          <p className="text-sm text-muted-foreground">Lucro real, com o preço e o custo registrados em cada venda.</p>
        </div>
        <div className="flex gap-1 rounded-full bg-muted p-1 text-sm">
          {[7, 30, 90].map((d) => (
            <button key={d} type="button" onClick={() => setDias(d)} className={`rounded-full px-3 py-1 ${dias === d ? "bg-card font-semibold shadow-sm" : "text-muted-foreground"}`}>{d} dias</button>
          ))}
        </div>
      </div>
      {isPending ? <p className="text-sm text-muted-foreground">Carregando…</p> : rel?.bloqueado ? (
        <div className="rounded-2xl border border-dashed border-border p-6 text-center text-sm"><p className="mb-3 text-muted-foreground">Relatórios de vendas fazem parte da assinatura Operah.</p><BotaoUpgrade texto="Fazer upgrade" /></div>
      ) : !rel ? <p className="text-sm text-muted-foreground">Sem acesso aos relatórios.</p> : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Resumo icone={Package} titulo="Produtos vendidos" valor={`${rel.quantidade} un.`} nota={`${rel.vendas} venda(s)`} />
            <Resumo icone={Coins} titulo="Faturamento com produtos" valor={brl(Number(rel.faturamento))} />
            <Resumo icone={TrendingUp} titulo="Custo dos vendidos" valor={brl(Number(rel.custo))} />
            <Resumo icone={Trophy} titulo="Lucro realizado" valor={brl(Number(rel.lucro))} destaque />
          </div>
          <div className="mt-5 grid gap-5 lg:grid-cols-3">
            <Lista titulo="Mais vendidos" itens={maisVendidos.map((p) => [p.nome, `${p.quantidade} un. · ${brl(Number(p.faturamento))}`])} />
            <Lista titulo="Maior margem" itens={maioresMargens.map((p) => [p.nome, `${p.margem}% · lucro ${brl(Number(p.lucro))}`])} />
            <div className="rounded-2xl border border-border bg-card p-5">
              <h3 className="mb-3 font-display font-semibold">Profissionais nas vendas</h3>
              {!rel.por_barbeiro.length ? <p className="text-sm text-muted-foreground">Nenhuma venda no período.</p> : (
                <ul className="space-y-3 text-sm">
                  {rel.por_barbeiro.map((b) => (
                    <li key={b.id ?? "sem"}>
                      <div className="flex justify-between gap-2"><span className="truncate font-medium">{b.nome}</span><span className="font-semibold">{brl(Number(b.lucro))}</span></div>
                      <div className="mt-1 h-1.5 rounded-full bg-muted"><div className="h-1.5 rounded-full bg-[var(--brand)]" style={{ width: `${Math.max(4, (Math.max(0, Number(b.lucro)) / maxBarb) * 100)}%` }} /></div>
                      <p className="mt-1 text-xs text-muted-foreground">{b.vendas} venda(s) · {b.quantidade} un. · {brl(Number(b.faturamento))}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}

function Lista({ titulo, itens }: { titulo: string; itens: [string, string][] }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <h3 className="mb-3 font-display font-semibold">{titulo}</h3>
      {!itens.length ? <p className="text-sm text-muted-foreground">Nenhuma venda no período.</p> : (
        <ol className="space-y-2 text-sm">
          {itens.map(([n, v], i) => <li key={n + i} className="flex justify-between gap-2"><span className="truncate">{i + 1}. {n}</span><span className="shrink-0 text-muted-foreground">{v}</span></li>)}
        </ol>
      )}
    </div>
  );
}

function dataLocal(iso: string | null | undefined) {
  if (!iso) return "";
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Lê a promoção do formulário. Sem preço promocional, limpa a promoção. */
function promocaoDoForm(f: FormData, preco: number) {
  const valor = String(f.get("preco_promocional") ?? "").trim();
  const ini = String(f.get("promocao_inicio") ?? "");
  const fim = String(f.get("promocao_fim") ?? "");
  if (!valor) return { preco_promocional: null, promocao_inicio: null, promocao_fim: null };
  const promo = Number(valor);
  if (!(promo >= 0 && promo < preco)) throw new Error("O preço promocional precisa ser menor que o preço de venda.");
  if (!fim) throw new Error("Informe até quando vale a promoção.");
  const inicio = ini ? new Date(`${ini}T00:00:00`) : null;
  const termino = new Date(`${fim}T23:59:59`);
  if (inicio && termino <= inicio) throw new Error("A data final da promoção precisa ser depois da inicial.");
  return { preco_promocional: promo, promocao_inicio: inicio?.toISOString() ?? null, promocao_fim: termino.toISOString() };
}

function CamposPromocao({ produto, venda }: { produto: Produto | null; venda: number }) {
  const [promo, setPromo] = useState(produto?.preco_promocional != null ? String(produto.preco_promocional) : "");
  const n = Number(promo);
  const desconto = promo && n < venda && venda > 0 ? Math.round((1 - n / venda) * 100) : 0;
  return (
    <div className="rounded-xl border border-border p-3">
      <p className="text-sm font-medium">Promoção "de/por" <span className="font-normal text-muted-foreground">(opcional)</span></p>
      <div className="mt-2 grid gap-3 sm:grid-cols-3">
        <Campo label="Preço promocional (R$)">
          <Input name="preco_promocional" type="number" min="0" step="0.01" value={promo} onChange={(e) => setPromo(e.target.value)} />
        </Campo>
        <Campo label="Começa em">
          <Input name="promocao_inicio" type="date" defaultValue={dataLocal(produto?.promocao_inicio)} />
        </Campo>
        <Campo label="Termina em">
          <Input name="promocao_fim" type="date" defaultValue={dataLocal(produto?.promocao_fim)} />
        </Campo>
      </div>
      {promo && (
        <p className={`mt-2 text-xs ${desconto > 0 ? "text-muted-foreground" : "text-destructive"}`}>
          {desconto > 0 ? `Na loja: de ${brl(venda)} por ${brl(n)} (selo -${desconto}%). Ao terminar, volta ao preço normal sozinho.` : "O preço promocional precisa ser menor que o preço de venda."}
        </p>
      )}
    </div>
  );
}
