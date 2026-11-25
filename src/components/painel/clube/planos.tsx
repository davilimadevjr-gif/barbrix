import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, IdCard, Plus, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Campo, ConfirmDialog, FormDialog } from "@/components/painel/form-dialog";
import { useTenant } from "@/lib/tenant";
import { brl, hojeISO } from "@/lib/tipos";
import { Abas, Cabecalho, dataCurta, FORMAS_PAG, Selo, sel } from "./comum";

type Tipo = "assinatura" | "pacote";
interface Plano { id: string; nome: string; descricao: string; preco: number; duracao_dias: number; ativo: boolean; servicos: { servico_id: string; quantidade: number | null }[] }
interface Venda { id: string; cliente_id: string | null; numero: number; plano_nome: string; cliente_nome: string; preco: number; forma_pagamento: string | null; inicio: string; validade: string | null; status: string; itens: { servico_id: string; nome: string; quantidade: number | null }[]; created_at: string; usos: { servico_id: string | null; created_at: string }[] }

const TEXTOS = {
  assinatura: { titulo: "Assinaturas", um: "assinatura", ajuda: "Crie planos com os serviços incluídos e a duração. Durante o período, o cliente usa os serviços incluídos quantas vezes quiser. Registre cada venda (o preço e a validade ficam gravados) e marque os usos para acompanhar a frequência." },
  pacote: { titulo: "Pacotes", um: "pacote", ajuda: "Combine serviços com uma quantidade de sessões (ex.: 4 cortes) e uma validade. Ao vender, o pacote fica no nome do cliente; a cada visita, registre o uso e o sistema desconta a sessão. Não é possível usar além do contratado nem depois da validade." },
};

export function PlanosClube({ tipo }: { tipo: Tipo }) {
  const t = TEXTOS[tipo];
  const { barbearia } = useTenant();
  const qc = useQueryClient();
  const [aba, setAba] = useState<"vendidas" | "gerenciar">("vendidas");
  const [editando, setEditando] = useState<Plano | "novo" | null>(null);
  const [vender, setVender] = useState(false);
  const [soVencendo, setSoVencendo] = useState(false);
  const [aberta, setAberta] = useState<string | null>(null);
  const [busca, setBusca] = useState("");

  const { data: planos = [] } = useQuery({
    queryKey: ["clube-planos", barbearia.id, tipo],
    queryFn: async () => {
      const { data, error } = await supabase.from("clube_planos").select("*, clube_plano_servicos(servico_id, quantidade)").eq("barbearia_id", barbearia.id).eq("tipo", tipo).order("created_at");
      if (error) throw error;
      return (data ?? []).map((p) => ({ ...p, preco: Number(p.preco), servicos: p.clube_plano_servicos })) as Plano[];
    },
  });
  const { data: vendas = [] } = useQuery({
    queryKey: ["clube-vendas", barbearia.id, tipo],
    queryFn: async () => {
      const { data, error } = await supabase.from("clube_vendas").select("*, clube_usos(servico_id, created_at)").eq("barbearia_id", barbearia.id).eq("tipo", tipo).order("created_at", { ascending: false }).limit(300);
      if (error) throw error;
      return (data ?? []).map((v) => ({ ...v, preco: Number(v.preco), usos: v.clube_usos })) as unknown as Venda[];
    },
  });
  const recarregar = () => { qc.invalidateQueries({ queryKey: ["clube-planos", barbearia.id, tipo] }); qc.invalidateQueries({ queryKey: ["clube-vendas", barbearia.id, tipo] }); };
  const hoje = hojeISO(barbearia.fuso);
  const vigente = (v: Venda) => v.status === "ativo" && (!v.validade || v.validade >= hoje);
  const termo = busca.trim().toLowerCase();
  const vencendo = (v: Venda) => v.status === "ativo" && !!v.validade && v.validade <= somar(hoje, 7) && !vendas.some((o) => (o as Venda & { renovacao_de?: string | null }).renovacao_de === v.id);
  const lista = vendas.filter((v) => (!soVencendo || vencendo(v)) && (!termo || `${v.cliente_nome} ${v.plano_nome} ${v.numero}`.toLowerCase().includes(termo)));
  const ativas = vendas.filter(vigente);
  const venda = vendas.find((v) => v.id === aberta) ?? null;

  return (
    <>
      <Cabecalho titulo={t.titulo} ajuda={t.ajuda} acao={
        <Button className="rounded-full" onClick={() => (aba === "gerenciar" ? setEditando("novo") : setVender(true))}>
          <Plus className="mr-1.5 h-4 w-4" /> {aba === "gerenciar" ? `Novo ${t.um === "pacote" ? "pacote" : "plano"}` : `Vender ${t.um}`}
        </Button>
      } />
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <Indicador titulo={`${t.titulo} ativas`.replace("Pacotes ativas", "Pacotes ativos")} valor={String(ativas.length)} />
        <Indicador titulo="Receita vendida (ativas)" valor={brl(ativas.reduce((s, v) => s + v.preco, 0))} />
        <Indicador titulo="Vencem em 7 dias" valor={String(ativas.filter((v) => v.validade && v.validade <= somar(hoje, 7)).length)} />
      </div>
      <div className="grid overflow-hidden rounded-2xl border border-border bg-card md:grid-cols-[220px_1fr]">
        <div className="p-3 md:p-5"><Abas abas={[["vendidas", `${t.titulo} vendid${tipo === "pacote" ? "os" : "as"}`], ["gerenciar", `Gerenciar ${t.titulo.toLowerCase()}`]]} ativa={aba} onAba={setAba} /></div>
        <div className="min-w-0 p-4 md:p-6">
          {aba === "vendidas" ? (
            <>
              <div className="relative mb-2">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder={`Pesquisar em ${t.titulo.toLowerCase()} vendid${tipo === "pacote" ? "os" : "as"}…`} className="h-12 pl-9" />
              </div>
              <div className="mb-2 flex gap-2">
                {([[false, "Todas"], [true, `Vencendo ou vencidas (${vendas.filter(vencendo).length})`]] as const).map(([val, rot]) => (
                  <button key={String(val)} type="button" onClick={() => setSoVencendo(val)} className={`rounded-full border px-3 py-1.5 text-sm ${soVencendo === val ? "border-brand bg-brand-soft font-medium" : "border-border"}`}>{rot}</button>
                ))}
              </div>
              {lista.length === 0 ? <Vazio texto={planos.length ? `Nenhum${tipo === "pacote" ? "" : "a"} ${t.um} vendid${tipo === "pacote" ? "o" : "a"} ainda.` : `Crie ${tipo === "pacote" ? "um pacote" : "um plano"} em “Gerenciar” para começar a vender.`} /> : (
                <ul className="divide-y divide-border">
                  {lista.map((v) => (
                    <li key={v.id}>
                      <button type="button" onClick={() => setAberta(v.id)} className="flex w-full items-center gap-4 py-4 text-left hover:bg-muted/40">
                        <Icone />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{v.plano_nome} · {brl(v.preco)}</span>
                          <span className="block truncate text-xs text-muted-foreground">{v.cliente_nome} · #{v.numero} · {dataCurta(v.inicio)}</span>
                        </span>
                        <Selo ativo={vigente(v)} texto={v.status === "cancelado" ? "Cancelado" : vigente(v) ? "Ativo" : "Vencido"} />
                        <span className="hidden w-28 text-right sm:block">
                          <span className="block font-semibold">{dataCurta(v.validade)}</span>
                          <span className="block text-xs text-muted-foreground">Válido até</span>
                        </span>
                        <ChevronRight className="h-5 w-5 text-muted-foreground" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : planos.length === 0 ? <Vazio texto={`Nenhum${tipo === "pacote" ? " pacote" : " plano"} criado.`} /> : (
            <ul className="divide-y divide-border">
              {planos.map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => setEditando(p)} className="flex w-full items-center gap-4 py-4 text-left hover:bg-muted/40">
                    <Icone />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{p.nome}</span>
                      <span className="block text-xs text-muted-foreground">{p.duracao_dias} dias · {p.servicos.length} serviço(s){p.ativo ? "" : " · desativado"}</span>
                    </span>
                    <span className="font-medium">{brl(p.preco)}</span>
                    <ChevronRight className="h-5 w-5 text-muted-foreground" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {editando && <EditorPlano tipo={tipo} plano={editando === "novo" ? null : editando} onFechar={() => setEditando(null)} onSalvo={recarregar} />}
      <VenderDialog aberto={vender} tipo={tipo} planos={planos.filter((p) => p.ativo)} onFechar={() => setVender(false)} onSalvo={recarregar} />
      {venda && <DetalheVenda venda={venda} tipo={tipo} vigente={vigente(venda)} onFechar={() => setAberta(null)} onMudou={recarregar} />}
    </>
  );
}

const somar = (d: string, n: number) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const Icone = () => <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground"><IdCard className="h-5 w-5" /></span>;
const Vazio = ({ texto }: { texto: string }) => <p className="py-12 text-center text-sm text-muted-foreground">{texto}</p>;
function Indicador({ titulo, valor }: { titulo: string; valor: string }) {
  return <div className="rounded-2xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">{titulo}</p><p className="mt-1 font-display text-2xl font-bold">{valor}</p></div>;
}

function EditorPlano({ tipo, plano, onFechar, onSalvo }: { tipo: Tipo; plano: Plano | null; onFechar: () => void; onSalvo: () => void }) {
  const { barbearia, servicos } = useTenant();
  const [nome, setNome] = useState(plano?.nome ?? "");
  const [descricao, setDescricao] = useState(plano?.descricao ?? "");
  const [preco, setPreco] = useState(String(plano?.preco ?? ""));
  const [duracao, setDuracao] = useState(plano?.duracao_dias ?? (tipo === "pacote" ? 90 : 30));
  const [ativo, setAtivo] = useState(plano?.ativo ?? true);
  const [itens, setItens] = useState(plano?.servicos ?? []);
  const [excluir, setExcluir] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const fora = servicos.filter((s) => !itens.some((i) => i.servico_id === s.id));

  const salvar = async () => {
    const valor = Number(preco.replace(",", "."));
    if (nome.trim().length < 2) return void toast.error("Informe o nome");
    if (!Number.isFinite(valor) || valor < 0) return void toast.error("Preço inválido");
    if (!itens.length) return void toast.error("Adicione ao menos um serviço");
    setSalvando(true);
    try {
      const dados = { barbearia_id: barbearia.id, tipo, nome: nome.trim(), descricao: descricao.trim(), preco: valor, duracao_dias: duracao, ativo };
      const r = plano ? await supabase.from("clube_planos").update(dados).eq("id", plano.id).select("id").single() : await supabase.from("clube_planos").insert(dados).select("id").single();
      if (r.error) throw r.error;
      const id = r.data.id;
      const d = await supabase.from("clube_plano_servicos").delete().eq("plano_id", id);
      if (d.error) throw d.error;
      const i = await supabase.from("clube_plano_servicos").insert(itens.map((x) => ({ plano_id: id, barbearia_id: barbearia.id, servico_id: x.servico_id, quantidade: tipo === "pacote" ? Math.max(1, x.quantidade ?? 1) : null })));
      if (i.error) throw i.error;
      onSalvo(); onFechar(); toast.success("Salvo");
    } catch (e) {
      toast.error((e as { message?: string }).message ?? "Não foi possível salvar");
    } finally { setSalvando(false); }
  };

  return (
    <Sheet open onOpenChange={(v) => !v && onFechar()}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-3xl [&>button]:hidden">
        <div className="flex items-center gap-3 border-b border-border px-5 py-4">
          <button type="button" aria-label="Fechar" onClick={onFechar} className="rounded-full p-1 hover:bg-muted"><X className="h-5 w-5" /></button>
          <SheetTitle className="flex-1 truncate font-display text-xl font-bold">{plano?.nome || (tipo === "pacote" ? "Novo pacote" : "Nova assinatura")}</SheetTitle>
          {plano && <Button variant="outline" size="icon" aria-label="Excluir" onClick={() => setExcluir(true)}><Trash2 className="h-4 w-4 text-destructive" /></Button>}
          <Button className="uppercase" disabled={salvando} onClick={salvar}>Salvar</Button>
        </div>
        <div className="grid flex-1 overflow-y-auto md:grid-cols-2">
          <div className="space-y-4 border-border p-5 md:border-r">
            <p className="text-sm text-muted-foreground">
              {tipo === "pacote" ? "Defina o nome, o preço e a quantidade de sessões de cada serviço. As sessões valem até o fim da duração." : "Insira o nome, uma breve descrição e o preço. Durante a duração da assinatura, o número de visitas aos serviços incluídos é ILIMITADO."}
            </p>
            <Campo label={tipo === "pacote" ? "Nome do pacote" : "Nome da assinatura"}><Input value={nome} maxLength={80} onChange={(e) => setNome(e.target.value)} placeholder={tipo === "pacote" ? "Pacote 4 atendimentos" : "Plano gold"} /></Campo>
            <Campo label="Descrição"><Textarea rows={4} maxLength={500} value={descricao} onChange={(e) => setDescricao(e.target.value)} /></Campo>
            <Campo label="Preço de venda (R$)"><Input inputMode="decimal" value={preco} onChange={(e) => setPreco(e.target.value)} placeholder="0,00" /></Campo>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={ativo} onChange={(e) => setAtivo(e.target.checked)} className="h-4 w-4 accent-[var(--brand)]" /> Disponível para venda</label>
          </div>
          <div className="space-y-4 p-5">
            <div className="flex items-center justify-between gap-3 border-b border-border pb-4">
              <span className="font-medium">Duração</span>
              <select className={`${sel} w-36`} value={duracao} onChange={(e) => setDuracao(Number(e.target.value))}>
                {[7, 15, 30, 60, 90, 180, 365].map((d) => <option key={d} value={d}>{d} dias</option>)}
              </select>
            </div>
            <p className="font-medium">Serviços {tipo === "pacote" ? "e sessões" : "disponíveis"}</p>
            {itens.map((i) => {
              const s = servicos.find((x) => x.id === i.servico_id);
              return (
                <div key={i.servico_id} className="flex items-center gap-3 rounded-xl bg-muted/60 p-3">
                  <span className="h-9 w-1 rounded-full bg-brand" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{s?.nome ?? "Serviço removido"}</span>
                    <span className="block text-xs text-muted-foreground">{s?.duracao ?? 0}min · Preço normal {brl(s?.preco ?? 0)}</span>
                  </span>
                  {tipo === "pacote" && (
                    <label className="flex items-center gap-1 text-xs text-muted-foreground">
                      <Input type="number" min={1} max={100} className="h-9 w-16" value={i.quantidade ?? 1}
                        onChange={(e) => setItens(itens.map((x) => (x.servico_id === i.servico_id ? { ...x, quantidade: Math.max(1, Number(e.target.value) || 1) } : x)))} /> sessões
                    </label>
                  )}
                  <button type="button" aria-label="Remover serviço" onClick={() => setItens(itens.filter((x) => x.servico_id !== i.servico_id))} className="rounded p-1 text-muted-foreground hover:text-destructive"><Trash2 className="h-4 w-4" /></button>
                </div>
              );
            })}
            {fora.length > 0 && (
              <select className={sel} value="" onChange={(e) => e.target.value && setItens([...itens, { servico_id: e.target.value, quantidade: tipo === "pacote" ? 1 : null }])}>
                <option value="">+ Adicionar serviços</option>
                {fora.map((s) => <option key={s.id} value={s.id}>{s.nome} · {brl(s.preco)}</option>)}
              </select>
            )}
            {tipo === "pacote" && itens.length > 0 && (() => {
              const normal = itens.reduce((t, i) => t + (servicos.find((s) => s.id === i.servico_id)?.preco ?? 0) * (i.quantidade ?? 1), 0);
              const v = Number(preco.replace(",", ".")) || 0;
              return <p className="rounded-xl border border-border p-3 text-sm">Valor avulso: <b>{brl(normal)}</b>{normal > v && v > 0 && <> · economia do cliente: <b className="text-success">{brl(normal - v)}</b></>}</p>;
            })()}
          </div>
        </div>
        <ConfirmDialog open={excluir} onOpenChange={setExcluir} titulo="Excluir?" descricao="As vendas já feitas continuam registradas."
          onConfirm={async () => {
            if (!plano) return;
            const { error } = await supabase.from("clube_planos").delete().eq("id", plano.id);
            if (error) return void toast.error("Não foi possível excluir");
            onSalvo(); onFechar(); toast.success("Excluído");
          }} />
      </SheetContent>
    </Sheet>
  );
}

function VenderDialog({ aberto, tipo, planos, onFechar, onSalvo }: { aberto: boolean; tipo: Tipo; planos: Plano[]; onFechar: () => void; onSalvo: () => void }) {
  const { barbearia, clientes } = useTenant();
  return (
    <FormDialog open={aberto} onOpenChange={(v) => !v && onFechar()} titulo={tipo === "pacote" ? "Vender pacote" : "Vender assinatura"} descricao="O preço e a validade vêm do plano e ficam gravados na venda." submitLabel="Registrar venda"
      onSubmit={async (f) => {
        const clienteId = String(f.get("cliente") || "");
        const cli = clientes.find((c) => c.id === clienteId);
        const nome = cli?.nome ?? String(f.get("nome") ?? "").trim();
        if (!f.get("plano")) return void toast.error("Escolha o plano");
        if (!nome) return void toast.error("Informe o cliente");
        const { error } = await supabase.from("clube_vendas").insert({ barbearia_id: barbearia.id, plano_id: String(f.get("plano")), cliente_id: cli?.id ?? null, cliente_nome: nome, forma_pagamento: String(f.get("forma") || "") || null, inicio: String(f.get("inicio") || hojeISO(barbearia.fuso)) });
        if (error) return void toast.error(error.message);
        onSalvo(); onFechar(); toast.success("Venda registrada");
      }}>
      {planos.length === 0 ? <p className="text-sm text-muted-foreground">Crie um plano em “Gerenciar” antes de vender.</p> : (
        <>
          <Campo label="Plano"><select name="plano" className={sel}>{planos.map((p) => <option key={p.id} value={p.id}>{p.nome} · {brl(p.preco)} · {p.duracao_dias} dias</option>)}</select></Campo>
          <Campo label="Cliente cadastrado"><select name="cliente" className={sel}><option value="">— outro (digitar abaixo) —</option>{[...clientes].sort((a, b) => a.nome.localeCompare(b.nome)).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Campo>
          <Campo label="Ou nome do cliente"><Input name="nome" maxLength={120} /></Campo>
          <div className="grid grid-cols-2 gap-3">
            <Campo label="Início"><Input name="inicio" type="date" defaultValue={hojeISO(barbearia.fuso)} /></Campo>
            <Campo label="Pagamento"><select name="forma" className={sel}><option value="">—</option>{Object.entries(FORMAS_PAG).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Campo>
          </div>
        </>
      )}
    </FormDialog>
  );
}

function DetalheVenda({ venda: v, tipo, vigente, onFechar, onMudou }: { venda: Venda; tipo: Tipo; vigente: boolean; onFechar: () => void; onMudou: () => void }) {
  const { barbearia } = useTenant();
  const [cancelar, setCancelar] = useState(false);
  const [renovando, setRenovando] = useState(false);
  const { clientes } = useTenant();
  const zap = (clientes.find((c) => c.id === v.cliente_id)?.whatsapp ?? "").replace(/\D/g, "");
  const renovar = async () => {
    if (renovando) return;
    setRenovando(true);
    const { error } = await supabase.rpc("renovar_clube_venda", { _venda: v.id, _forma: v.forma_pagamento ?? "" });
    setRenovando(false);
    if (error) return void toast.error(error.message);
    onMudou(); onFechar(); toast.success("Renovado. A nova validade começa após o vencimento atual.");
  };
  const usar = async (servicoId: string) => {
    const { error } = await supabase.from("clube_usos").insert({ barbearia_id: barbearia.id, venda_id: v.id, servico_id: servicoId });
    if (error) return void toast.error(error.message);
    onMudou(); toast.success("Uso registrado");
  };
  return (
    <Sheet open onOpenChange={(o) => !o && onFechar()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
        <SheetTitle className="font-display text-xl">{v.plano_nome}</SheetTitle>
        <div className={`mt-4 rounded-xl px-4 py-3 text-center text-sm font-bold uppercase ${vigente ? "bg-success/15 text-success" : "bg-muted text-muted-foreground"}`}>
          {v.status === "cancelado" ? "Cancelado" : vigente ? "Ativo" : "Vencido"} · #{v.numero}
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <div><dt className="text-xs text-muted-foreground">Cliente</dt><dd className="font-medium">{v.cliente_nome}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Valor</dt><dd className="font-medium">{brl(v.preco)}{v.forma_pagamento ? ` · ${FORMAS_PAG[v.forma_pagamento] ?? v.forma_pagamento}` : ""}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Início</dt><dd className="font-medium">{dataCurta(v.inicio)}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Válido até</dt><dd className="font-medium">{dataCurta(v.validade)}</dd></div>
        </dl>
        <p className="mt-6 font-medium">Serviços {tipo === "pacote" ? "e sessões" : "incluídos"}</p>
        <ul className="mt-2 space-y-2">
          {v.itens.map((i) => {
            const usados = v.usos.filter((u) => u.servico_id === i.servico_id).length;
            const resta = i.quantidade == null ? null : i.quantidade - usados;
            return (
              <li key={i.servico_id} className="flex items-center gap-3 rounded-xl bg-muted/60 p-3 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{i.nome}</span>
                  <span className="block text-xs text-muted-foreground">{resta == null ? `Ilimitado · ${usados} uso(s)` : `${usados} de ${i.quantidade} usadas · restam ${resta}`}</span>
                  {resta != null && <span className="mt-1.5 block h-1.5 rounded-full bg-background"><span className="block h-1.5 rounded-full bg-brand" style={{ width: `${(usados / (i.quantidade || 1)) * 100}%` }} /></span>}
                </span>
                <Button size="sm" variant="outline" disabled={!vigente || resta === 0} onClick={() => usar(i.servico_id)}>Registrar uso</Button>
              </li>
            );
          })}
        </ul>
        {v.usos.length > 0 && (
          <>
            <p className="mt-6 font-medium">Histórico de uso</p>
            <ul className="mt-2 divide-y divide-border text-sm">
              {[...v.usos].sort((a, b) => b.created_at.localeCompare(a.created_at)).map((u, k) => (
                <li key={k} className="flex justify-between py-2"><span>{v.itens.find((i) => i.servico_id === u.servico_id)?.nome ?? "Serviço"}</span><span className="text-muted-foreground">{new Date(u.created_at).toLocaleString("pt-BR", { timeZone: barbearia.fuso, dateStyle: "short", timeStyle: "short" })}</span></li>
              ))}
            </ul>
          </>
        )}
        {v.status === "ativo" && (
          <div className="mt-8 grid gap-2 sm:grid-cols-2">
            <Button className="rounded-full" disabled={renovando} onClick={renovar}>{renovando ? "Renovando..." : "Renovar"}</Button>
            {zap && <Button asChild variant="outline" className="rounded-full"><a target="_blank" rel="noreferrer" href={`https://wa.me/${zap}?text=${encodeURIComponent(`Olá, ${v.cliente_nome.split(" ")[0]}! Seu ${tipo === "pacote" ? "pacote" : "plano"} "${v.plano_nome}" ${vigente ? `vence em ${dataCurta(v.validade)}` : "venceu"}. Quer renovar?`)}`}>Lembrar no WhatsApp</a></Button>}
          </div>
        )}
        {v.status === "ativo" && <Button variant="outline" className="mt-2 w-full text-destructive" onClick={() => setCancelar(true)}>Cancelar {tipo}</Button>}
        <ConfirmDialog open={cancelar} onOpenChange={setCancelar} titulo="Cancelar?" descricao="O cliente não poderá mais usar. O registro da venda continua no histórico."
          onConfirm={async () => {
            const { error } = await supabase.from("clube_vendas").update({ status: "cancelado" }).eq("id", v.id);
            if (error) return void toast.error("Não foi possível cancelar");
            onMudou(); setCancelar(false); toast.success("Cancelado");
          }} />
      </SheetContent>
    </Sheet>
  );
}
