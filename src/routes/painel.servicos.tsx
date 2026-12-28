import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { AlertTriangle, Clock, Copy, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { categoriasDe, metricasServicos, nomeCopia } from "@/lib/servicos-metricas";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import { PageHeader } from "@/components/painel/page-header";
import { Campo, ConfirmDialog, FormDialog } from "@/components/painel/form-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { brl, hojeISO, type Servico } from "@/lib/tipos";
import { useTenant } from "@/lib/tenant";
import { useOpcoesServicos } from "@/lib/opcoes-servicos";
import { Textarea } from "@/components/ui/textarea";
import { CamposOpcoes, opcoesDe, salvarOpcoes, type OpcoesForm } from "@/components/painel/servicos/opcoes-form";
import { CategoriasDialog } from "@/components/painel/servicos/categorias-dialog";

export const Route = createFileRoute("/painel/servicos")({
  head: () => ({
    meta: [
      { title: "Serviços — Marrqá" },
      {
        name: "description",
        content: "Cadastre e edite serviços do estabelecimento com preço, duração e categoria.",
      },
      { property: "og:title", content: "Serviços — Marrqá" },
      { property: "og:description", content: "Preço, duração e categoria dos serviços." },
    ],
  }),
  component: Servicos,
});

function Servicos() {
  const { servicos, barbeiros, barbeiroServicos, salvarServico, removerServico, definirBarbeirosDoServico, agendamentos, barbearia, recarregar } =
    useTenant();
  const extras = useOpcoesServicos(barbearia.id, servicos);
  const [form, setForm] = useState<OpcoesForm>({ variacoes: [], adicionais: [], inclui: [] });
  const [categoriasAberto, setCategoriasAberto] = useState(false);
  const [busca, setBusca] = useState("");
  const [cat, setCat] = useState<string | null>(null);
  const [duplicando, setDuplicando] = useState(false);
  // Na ordem definida em "Categorias".
  const categorias = useMemo(() => {
    const ordem = [...new Set(extras.servicos.map((s) => s.categoria.trim()).filter(Boolean))];
    return ordem.length ? ordem : categoriasDe(servicos);
  }, [servicos, extras.servicos]);
  const met = useMemo(() => metricasServicos(agendamentos, hojeISO(barbearia.fuso)), [agendamentos, barbearia.fuso]);
  const norm = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const filtrados = servicos.filter((s) => (!cat || s.categoria.trim() === cat) && norm(s.nome).includes(norm(busca.trim())));
  const posicao = (g: string) => (categorias.indexOf(g) + 1 || categorias.length + 1);
  const grupos = [...new Set(filtrados.map((s) => s.categoria.trim() || "Sem categoria"))].sort((a, b) => posicao(a) - posicao(b))
    .map((g) => ({ g, lista: filtrados.filter((s) => (s.categoria.trim() || "Sem categoria") === g).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")) }));
  const precoMedio = servicos.length ? servicos.reduce((t, s) => t + Number(s.preco), 0) / servicos.length : 0;
  const duracaoMedia = servicos.length ? Math.round(servicos.reduce((t, s) => t + s.duracao, 0) / servicos.length) : 0;
  const top = [...servicos].sort((a, b) => (met[b.id]?.qtd ?? 0) - (met[a.id]?.qtd ?? 0))[0];
  const topQtd = top ? met[top.id]?.qtd ?? 0 : 0;
  const duplicar = async (s: Servico) => {
    if (duplicando) return;
    setDuplicando(true);
    try {
      const id = await salvarServico({ nome: nomeCopia(s.nome, servicos.map((x) => x.nome)), categoria: s.categoria, duracao: s.duracao, margem_min: s.margem_min ?? 0, preco: s.preco, descricao: s.descricao ?? "", ativo: s.ativo ?? true, online: s.online ?? true });
      const copia = opcoesDe(s.id, extras.opcoes);
      await salvarOpcoes(id, { ...copia, variacoes: copia.variacoes.map((v) => ({ ...v, id: null })) });
      extras.recarregar();
      await definirBarbeirosDoServico(id, barbeiroServicos.filter((v) => v.servico_id === s.id).map((v) => ({ barbeiro_id: v.barbeiro_id, preco: v.preco ?? null })));
      toast.success("Serviço duplicado");
    } catch { toast.error("Não foi possível duplicar"); } finally { setDuplicando(false); }
  };
  const [editando, setEditando] = useState<Servico | null>(null);
  const [aberto, setAberto] = useState(false);
  const [excluir, setExcluir] = useState<Servico | null>(null);
  const [vinculos, setVinculos] = useState<Record<string, { on: boolean; preco: string }>>({});

  const abrir = (s: Servico | null) => {
    setEditando(s);
    setForm(opcoesDe(s?.id ?? null, extras.opcoes));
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
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="rounded-full" disabled={!extras.pronto || !categorias.length} onClick={() => setCategoriasAberto(true)}>
              Categorias
            </Button>
            <Button className="rounded-full" disabled={!extras.pronto} onClick={() => abrir(null)}>
              <Plus className="mr-1.5 h-4 w-4" /> Novo serviço
            </Button>
          </div>
        }
      />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Serviços", String(servicos.length)],
          ["Preço médio", brl(precoMedio)],
          ["Duração média", `${duracaoMedia} min`],
          ["Mais agendado (30 dias)", top && topQtd ? `${top.nome} · ${topQtd}` : "—"],
        ].map(([r, v]) => (
          <div key={r} className="min-w-0 rounded-2xl border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">{r}</p>
            <p className="mt-1 truncate font-display text-lg font-semibold sm:text-xl">{v}</p>
          </div>
        ))}
      </div>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar serviço" className="h-11 rounded-full pl-9" aria-label="Buscar serviço" />
        </div>
        {categorias.length > 1 && (
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 [scrollbar-width:none]">
            {[null, ...categorias].map((c) => (
              <button key={c ?? "todas"} type="button" onClick={() => setCat(c)}
                className={`min-h-9 shrink-0 rounded-full border px-3.5 text-sm ${cat === c ? "border-foreground bg-foreground text-background" : "border-border text-muted-foreground hover:text-foreground"}`}>
                {c ?? "Todas"}
              </button>
            ))}
          </div>
        )}
      </div>

      {extras.erro && <p className="mb-4 text-sm text-destructive">Não foi possível carregar variações e adicionais. Recarregue a página.</p>}
      <div className="space-y-6">
        {grupos.map(({ g, lista }) => (
          <section key={g}>
            {grupos.length > 1 && <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{g} · {lista.length}</h2>}
            <div className="grid gap-3 lg:grid-cols-2">
              {lista.map((s) => {
                const vinc = barbeiroServicos.filter((v) => v.servico_id === s.id);
                const profs = vinc.map((v) => barbeiros.find((b) => b.id === v.barbeiro_id)).filter((b): b is NonNullable<typeof b> => !!b);
                const m = met[s.id];
                return (
                  <div key={s.id} className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-soft)] sm:p-5">
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-display font-semibold">{s.nome}</p>
                          {s.categoria.trim() && <Badge variant="secondary">{s.categoria}</Badge>}
                          {s.ativo === false ? <Badge variant="outline">Inativo</Badge> : s.online === false && <Badge variant="outline">Só no balcão</Badge>}
                          {extras.opcoes.combos.some((c) => c.combo_id === s.id) && <Badge variant="outline">Combo</Badge>}
                        </div>
                        <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                          <Clock className="h-3.5 w-3.5 shrink-0" /> {s.duracao} min{s.margem_min ? ` + ${s.margem_min} min de limpeza` : ""}
                          {(() => {
                            const n = extras.opcoes.variacoes.filter((v) => v.servico_id === s.id).length;
                            const a = extras.opcoes.ligacoes.filter((l) => l.servico_id === s.id).length;
                            return `${n ? ` · ${n} variação(ões)` : ""}${a ? ` · ${a} adicional(is)` : ""}`;
                          })()}
                        </p>
                      </div>
                      <p className="font-display text-lg font-bold">{brl(s.preco)}</p>
                    </div>
                    {profs.length === 0 ? (
                      <p className="flex items-center gap-1.5 rounded-xl bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">
                        <AlertTriangle className="h-4 w-4 shrink-0" /> Nenhum profissional faz este serviço — clientes não verão horários.
                      </p>
                    ) : (
                      <div className="flex items-center gap-2">
                        <div className="flex -space-x-2">
                          {profs.slice(0, 5).map((b) => b.foto
                            ? <img key={b.id} src={b.foto} alt={b.nome} title={b.nome} className="h-7 w-7 rounded-full border-2 border-card object-cover" />
                            : <span key={b.id} title={b.nome} className="grid h-7 w-7 place-items-center rounded-full border-2 border-card bg-muted text-xs font-medium">{b.nome.slice(0, 1).toUpperCase()}</span>)}
                        </div>
                        <span className="truncate text-xs text-muted-foreground">{profs.length === 1 ? profs[0]!.nome : `${profs.length} profissionais`}</span>
                      </div>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                      <p className="text-xs text-muted-foreground">
                        Últimos 30 dias: <span className="font-medium text-foreground">{m?.qtd ?? 0} agend.</span> · <span className="font-medium text-foreground">{brl(m?.receita ?? 0)}</span>
                      </p>
                      <div className="flex gap-1">
                        <Button size="icon" variant="ghost" aria-label="Duplicar" title="Duplicar" disabled={duplicando || !extras.pronto} onClick={() => duplicar(s)}><Copy className="h-4 w-4" /></Button>
                        <Button size="icon" variant="ghost" aria-label="Editar" title="Editar" disabled={!extras.pronto} onClick={() => abrir(s)}><Pencil className="h-4 w-4" /></Button>
                        <Button size="icon" variant="ghost" aria-label="Excluir" title="Excluir" onClick={() => setExcluir(s)}><Trash2 className="h-4 w-4" /></Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
        {servicos.length === 0 && (
          <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">Nenhum serviço cadastrado.</p>
        )}
        {servicos.length > 0 && filtrados.length === 0 && (
          <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">Nenhum serviço encontrado.</p>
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
              descricao: String(f.get("descricao") ?? "").trim(),
              ativo: f.get("ativo") === "on",
              online: f.get("online") === "on",
            });
            await salvarOpcoes(id, form);
            extras.recarregar();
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
          <Input name="categoria" list="categorias-servico" defaultValue={editando?.categoria ?? categorias[0] ?? "Cabelo"} />
          <datalist id="categorias-servico">{categorias.map((c) => <option key={c} value={c} />)}</datalist>
        </Campo>
        <Campo label="Descrição (aparece na página de reserva)">
          <Textarea name="descricao" maxLength={600} defaultValue={editando?.descricao} />
        </Campo>
        <div className="flex flex-wrap gap-4 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" name="ativo" defaultChecked={editando?.ativo ?? true} /> Ativo</label>
          <label className="flex items-center gap-2"><input type="checkbox" name="online" defaultChecked={editando?.online ?? true} /> Disponível na reserva online</label>
        </div>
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
        <CamposOpcoes barbeariaId={barbearia.id} servicoId={editando?.id ?? null} servicos={servicos} opcoes={extras.opcoes} valor={form} onChange={setForm} recarregar={extras.recarregar} />
      </FormDialog>

      <CategoriasDialog
        aberto={categoriasAberto}
        onFechar={() => setCategoriasAberto(false)}
        barbeariaId={barbearia.id}
        categorias={categorias}
        onSalvo={async () => { await recarregar(); await extras.recarregar(); }}
      />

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
