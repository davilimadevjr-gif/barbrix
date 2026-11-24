import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Gift, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Campo, ConfirmDialog, FormDialog } from "@/components/painel/form-dialog";
import { useTenant, useTermos } from "@/lib/tenant";
import { Switch } from "@/components/ui/switch";
import { brl, hojeISO } from "@/lib/tipos";
import { Cabecalho, dataCurta, FORMAS_PAG, Selo, sel } from "./comum";

interface Cartao { id: string; codigo: string; comprador: string; presenteado: string; mensagem: string; valor: number; saldo: number; forma_pagamento: string | null; validade: string | null; status: string; created_at: string; cartao_usos: { valor: number; descricao: string; created_at: string }[] }

export function CartoesPresente() {
  const { barbearia, recarregar: recarregarTenant } = useTenant();
  const tt = useTermos();
  const [valoresTxt, setValoresTxt] = useState((barbearia.cartao_presente_valores ?? [50, 100, 150]).join(", "));
  const salvarVitrine = async (ativo: boolean) => {
    const valores = valoresTxt.split(/[,;\s]+/).map((v) => Number(v.replace(",", "."))).filter((v) => v > 0);
    const { error } = await supabase.rpc("configurar_cartao_presente", { _ativo: ativo, _valores: valores });
    if (error) { toast.error(error.message.includes("valores") ? error.message : "Não foi possível salvar."); return; }
    await recarregarTenant(); toast.success(ativo ? "Cartão presente visível na sua página" : "Cartão presente oculto da sua página");
  };
  const qc = useQueryClient();
  const [novo, setNovo] = useState(false);
  const [aberto, setAberto] = useState<string | null>(null);
  const [busca, setBusca] = useState("");
  const { data: cartoes = [] } = useQuery({
    queryKey: ["cartoes", barbearia.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("cartoes_presente").select("*, cartao_usos(valor, descricao, created_at)").eq("barbearia_id", barbearia.id).order("created_at", { ascending: false }).limit(300);
      if (error) throw error;
      return (data ?? []).map((c) => ({ ...c, valor: Number(c.valor), saldo: Number(c.saldo) })) as unknown as Cartao[];
    },
  });
  const recarregar = () => qc.invalidateQueries({ queryKey: ["cartoes", barbearia.id] });
  const hoje = hojeISO(barbearia.fuso);
  const valido = (c: Cartao) => c.status === "ativo" && c.saldo > 0 && (!c.validade || c.validade >= hoje);
  const t = busca.trim().toLowerCase();
  const lista = cartoes.filter((c) => !t || `${c.codigo} ${c.presenteado} ${c.comprador}`.toLowerCase().includes(t));
  const cartao = cartoes.find((c) => c.id === aberto) ?? null;
  const saldoAberto = cartoes.filter(valido).reduce((s, c) => s + c.saldo, 0);

  return (
    <>
      <Cabecalho titulo="Cartões presente" ajuda="Venda um cartão com valor em reais. O sistema gera um código único; quando o presenteado vier, busque pelo código e registre o resgate: o valor é descontado do saldo, sem nunca ficar negativo." acao={
        <Button className="rounded-full" onClick={() => setNovo(true)}><Plus className="mr-1.5 h-4 w-4" /> Vender cartão</Button>
      } />
      <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 sm:flex-row sm:items-center">
        <div className="flex flex-1 items-center gap-3">
          <Switch aria-label="Vender cartão presente na minha página" checked={!!barbearia.cartao_presente_publico} onCheckedChange={salvarVitrine} />
          <div><p className="text-sm font-medium">Vender cartão presente na minha página</p><p className="text-xs text-muted-foreground">O cliente escolhe um valor e fala com você no WhatsApp.</p></div>
        </div>
        <div className="flex items-center gap-2">
          <Input aria-label="Valores sugeridos" className="w-44" value={valoresTxt} onChange={(e) => setValoresTxt(e.target.value)} placeholder="50, 100, 150" />
          <Button variant="outline" className="rounded-full" onClick={() => salvarVitrine(!!barbearia.cartao_presente_publico)}>Salvar valores</Button>
        </div>
      </div>
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <Ind t="Cartões vendidos" v={String(cartoes.filter((c) => c.status === "ativo").length)} />
        <Ind t="Total vendido" v={brl(cartoes.filter((c) => c.status === "ativo").reduce((s, c) => s + c.valor, 0))} />
        <Ind t="Saldo a resgatar" v={brl(saldoAberto)} />
      </div>
      <div className="rounded-2xl border border-border bg-card p-4 md:p-6">
        <div className="relative mb-2">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Pesquisar por código ou nome…" className="h-12 pl-9" />
        </div>
        {lista.length === 0 ? <p className="py-12 text-center text-sm text-muted-foreground">Nenhum cartão presente ainda.</p> : (
          <ul className="divide-y divide-border">
            {lista.map((c) => (
              <li key={c.id}>
                <button type="button" onClick={() => setAberto(c.id)} className="flex w-full items-center gap-4 py-4 text-left hover:bg-muted/40">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-soft text-brand"><Gift className="h-5 w-5" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{c.presenteado} · {brl(c.valor)}</span>
                    <span className="block truncate text-xs text-muted-foreground font-mono">{c.codigo} · {dataCurta(c.created_at)}</span>
                  </span>
                  <Selo ativo={valido(c)} texto={c.status === "cancelado" ? "Cancelado" : c.saldo <= 0 ? "Usado" : valido(c) ? "Ativo" : "Vencido"} />
                  <span className="w-24 text-right"><span className="block font-semibold">{brl(c.saldo)}</span><span className="block text-xs text-muted-foreground">Saldo</span></span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <FormDialog open={novo} onOpenChange={setNovo} titulo="Vender cartão presente" submitLabel="Registrar venda"
        onSubmit={async (f) => {
          const valor = Number(String(f.get("valor") ?? "").replace(",", "."));
          if (!(valor > 0)) return void toast.error("Informe o valor");
          const meses = Number(f.get("validade") || 0);
          const validade = meses ? (() => { const d = new Date(`${hoje}T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + meses); return d.toISOString().slice(0, 10); })() : null;
          const { data, error } = await supabase.from("cartoes_presente").insert({ barbearia_id: barbearia.id, valor, saldo: valor, presenteado: String(f.get("presenteado") ?? "").trim(), comprador: String(f.get("comprador") ?? "").trim(), mensagem: String(f.get("mensagem") ?? "").trim(), forma_pagamento: String(f.get("forma") || "") || null, validade }).select("id").single();
          if (error) return void toast.error(error.message);
          recarregar(); setNovo(false); setAberto(data.id); toast.success("Cartão criado");
        }}>
        <div className="grid grid-cols-2 gap-3">
          <Campo label="Para (presenteado)"><Input name="presenteado" required maxLength={120} /></Campo>
          <Campo label="De (comprador)"><Input name="comprador" maxLength={120} /></Campo>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <Campo label="Valor (R$)"><Input name="valor" inputMode="decimal" required placeholder="100,00" /></Campo>
          <Campo label="Validade"><select name="validade" className={sel} defaultValue="6"><option value="3">3 meses</option><option value="6">6 meses</option><option value="12">12 meses</option><option value="0">Sem validade</option></select></Campo>
          <Campo label="Pagamento"><select name="forma" className={sel}><option value="">—</option>{Object.entries(FORMAS_PAG).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Campo>
        </div>
        <Campo label="Mensagem (opcional)"><Textarea name="mensagem" rows={2} maxLength={300} /></Campo>
      </FormDialog>

      {cartao && <Detalhe c={cartao} valido={valido(cartao)} onFechar={() => setAberto(null)} onMudou={recarregar} />}
    </>
  );
}

const Ind = ({ t, v }: { t: string; v: string }) => <div className="rounded-2xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">{t}</p><p className="mt-1 font-display text-2xl font-bold">{v}</p></div>;

function Detalhe({ c, valido, onFechar, onMudou }: { c: Cartao; valido: boolean; onFechar: () => void; onMudou: () => void }) {
  const tt = useTermos();
  const { barbearia } = useTenant();
  const [valor, setValor] = useState("");
  const [desc, setDesc] = useState("");
  const [cancelar, setCancelar] = useState(false);
  const resgatar = async () => {
    const v = Number(valor.replace(",", "."));
    if (!(v > 0)) return void toast.error("Informe o valor do resgate");
    const { error } = await supabase.from("cartao_usos").insert({ barbearia_id: barbearia.id, cartao_id: c.id, valor: v, descricao: desc.trim().slice(0, 120) });
    if (error) return void toast.error(error.message);
    setValor(""); setDesc(""); onMudou(); toast.success("Resgate registrado");
  };
  return (
    <Sheet open onOpenChange={(o) => !o && onFechar()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
        <SheetTitle className="sr-only">Cartão presente</SheetTitle>
        <div className="mt-6 rounded-2xl bg-foreground p-6 text-background shadow-lg">
          <div className="flex items-center justify-between"><span className="font-display text-lg font-bold">{barbearia.nome}</span><Gift className="h-6 w-6" /></div>
          <p className="mt-6 text-xs opacity-70">Cartão presente para</p>
          <p className="font-display text-xl font-semibold">{c.presenteado}</p>
          {c.mensagem && <p className="mt-2 text-sm italic opacity-80">“{c.mensagem}”</p>}
          <div className="mt-6 flex items-end justify-between">
            <button type="button" onClick={() => { void navigator.clipboard?.writeText(c.codigo); toast.success("Código copiado"); }} className="flex items-center gap-1.5 font-mono text-lg tracking-widest">{c.codigo} <Copy className="h-4 w-4 opacity-70" /></button>
            <span className="text-right"><span className="block text-xs opacity-70">Saldo</span><span className="font-display text-2xl font-bold">{brl(c.saldo)}</span></span>
          </div>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <div><dt className="text-xs text-muted-foreground">Valor original</dt><dd className="font-medium">{brl(c.valor)}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Válido até</dt><dd className="font-medium">{c.validade ? dataCurta(c.validade) : "Sem validade"}</dd></div>
          {c.comprador && <div><dt className="text-xs text-muted-foreground">Comprado por</dt><dd className="font-medium">{c.comprador}</dd></div>}
          <div><dt className="text-xs text-muted-foreground">Pagamento</dt><dd className="font-medium">{c.forma_pagamento ? FORMAS_PAG[c.forma_pagamento] ?? c.forma_pagamento : "—"}</dd></div>
        </dl>
        {valido && (
          <div className="mt-6 space-y-3 rounded-xl border border-border p-4">
            <p className="font-medium">Registrar resgate</p>
            <div className="grid grid-cols-[110px_1fr] gap-2">
              <Input inputMode="decimal" placeholder="R$ 0,00" value={valor} onChange={(e) => setValor(e.target.value)} />
              <Input placeholder={`${tt.exemploServico}, produto…`} value={desc} onChange={(e) => setDesc(e.target.value)} />
            </div>
            <Button className="w-full" onClick={resgatar}>Descontar do saldo</Button>
          </div>
        )}
        {c.cartao_usos.length > 0 && (
          <ul className="mt-6 divide-y divide-border text-sm">
            {[...c.cartao_usos].sort((a, b) => b.created_at.localeCompare(a.created_at)).map((u, i) => (
              <li key={i} className="flex justify-between gap-2 py-2"><span className="truncate">{u.descricao || "Resgate"} · {new Date(u.created_at).toLocaleDateString("pt-BR")}</span><span className="font-medium">− {brl(Number(u.valor))}</span></li>
            ))}
          </ul>
        )}
        {c.status === "ativo" && <Button variant="outline" className="mt-8 w-full text-destructive" onClick={() => setCancelar(true)}>Cancelar cartão</Button>}
        <ConfirmDialog open={cancelar} onOpenChange={setCancelar} titulo="Cancelar cartão?" descricao="O saldo deixa de poder ser usado. O histórico continua salvo."
          onConfirm={async () => {
            const { error } = await supabase.from("cartoes_presente").update({ status: "cancelado" }).eq("id", c.id);
            if (error) return void toast.error("Não foi possível cancelar");
            onMudou(); setCancelar(false); toast.success("Cartão cancelado");
          }} />
      </SheetContent>
    </Sheet>
  );
}
