import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Gift, MessageCircle, Search, Settings2, Trophy } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FidelidadeCliente } from "./fidelidade-cliente";
import { META_PADRAO, RECOMPENSA_PADRAO, progresso } from "@/lib/fidelidade";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/lib/tenant";
import { formatarTelefone, telefoneCanonico } from "@/lib/telefone";

const MEDALHA = ["🥇", "🥈", "🥉"];

export function Fidelidade() {
  const { barbearia, recarregar } = useTenant();
  const [salvando, setSalvando] = useState(false);
  const [busca, setBusca] = useState("");
  const [ordem, setOrdem] = useState<"pontos" | "nome">("pontos");
  const ativa = barbearia.fidelidade_ativa ?? false;
  const meta = barbearia.fidelidade_meta ?? META_PADRAO;
  const recompensa = barbearia.fidelidade_recompensa ?? RECOMPENSA_PADRAO;
  const [aberto, setAberto] = useState<{ cliente_id: string; nome: string; whatsapp: string } | null>(null);
  const [regra, setRegra] = useState({ meta: String(meta), recompensa, mensagens: !!barbearia.fidelidade_mensagens });
  const regraMudou = regra.meta !== String(meta) || regra.recompensa !== recompensa || regra.mensagens !== !!barbearia.fidelidade_mensagens;
  const salvarRegra = async () => {
    setSalvando(true);
    try {
      const { error } = await supabase.rpc("configurar_regra_fidelidade", { _meta: Number(regra.meta), _recompensa: regra.recompensa, _mensagens: regra.mensagens });
      if (error) throw error; await recarregar(); toast.success("Regra da fidelidade salva");
    } catch (e) { toast.error((e as { message?: string }).message ?? "Não foi possível salvar."); } finally { setSalvando(false); }
  };
  const { data, isPending, isError } = useQuery({
    queryKey: ["fidelidade_saldos", barbearia.id], enabled: ativa,
    queryFn: async () => { const r = await supabase.rpc("fidelidade_saldos"); if (r.error) throw r.error; return r.data; },
  });
  const todos = useMemo(() => [...(data ?? [])].map((c) => ({ ...c, pontos: Number(c.saldo) })).sort((a, b) => b.pontos - a.pontos), [data]);
  const comPontos = todos.filter((c) => c.pontos > 0);
  const total = todos.reduce((s, c) => s + c.pontos, 0);
  const max = comPontos[0]?.pontos ?? 1;
  const q = busca.toLowerCase(); const dig = busca.replace(/\D/g, "");
  const lista = todos.filter((c) => c.nome.toLowerCase().includes(q) || (dig !== "" && c.whatsapp.includes(dig)))
    .sort((a, b) => (ordem === "nome" ? a.nome.localeCompare(b.nome) : b.pontos - a.pontos));
  const zap = (c: { nome: string; whatsapp: string; pontos: number }) =>
    `https://wa.me/${telefoneCanonico(c.whatsapp)}?text=${encodeURIComponent(`Olá, ${c.nome.split(" ")[0]}! Você já tem ${c.pontos} ${c.pontos === 1 ? "ponto" : "pontos"} no nosso programa de fidelidade em ${barbearia.nome}. Obrigado pela preferência!`)}`;

  const alternar = async (v: boolean) => {
    setSalvando(true);
    try { const { error } = await supabase.rpc("configurar_fidelidade", { _ativa: v }); if (error) throw error; await recarregar(); toast.success(v ? "Fidelidade ativada" : "Fidelidade desativada"); }
    catch { toast.error("Não foi possível alterar a fidelidade."); } finally { setSalvando(false); }
  };

  return <section className="space-y-5">
    <div className="flex items-start justify-between gap-4 rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]">
      <div className="flex gap-3">
        <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${ativa ? "bg-brand/15 text-brand" : "bg-muted text-muted-foreground"}`}><Gift className="h-5 w-5" /></span>
        <div>
          <h2 className="font-display text-lg font-semibold">Programa de fidelidade · {ativa ? "Ativo" : "Desativado"}</h2>
          <p className="mt-1 text-sm text-muted-foreground">Cada atendimento concluído vale 1 ponto; {meta} pontos valem {recompensa}. Desativar só esconde a fidelidade: o histórico continua salvo.</p>
        </div>
      </div>
      <Switch aria-label="Ativar fidelidade" checked={ativa} disabled={salvando} onCheckedChange={alternar} />
    </div>

    {ativa && <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]">
      <p className="mb-3 flex items-center gap-2 font-medium"><Settings2 className="h-4 w-4 text-brand" /> Recompensa</p>
      <div className="grid gap-3 sm:grid-cols-[120px_1fr]">
        <label className="text-sm"><span className="mb-1 block text-xs text-muted-foreground">Pontos para trocar</span><Input type="number" min={1} max={1000} value={regra.meta} onChange={(e) => setRegra({ ...regra, meta: e.target.value })} /></label>
        <label className="text-sm"><span className="mb-1 block text-xs text-muted-foreground">O cliente ganha</span><Input maxLength={80} value={regra.recompensa} onChange={(e) => setRegra({ ...regra, recompensa: e.target.value })} placeholder="1 serviço grátis" /></label>
      </div>
      <div className="mt-4 flex items-start gap-3">
        <Switch aria-label="Enviar mensagens de fidelidade pelo WhatsApp" checked={regra.mensagens} onCheckedChange={(v) => setRegra({ ...regra, mensagens: v })} />
        <div className="text-sm"><p className="font-medium">Enviar mensagens de fidelidade pelo WhatsApp</p><p className="text-xs text-muted-foreground">Aniversário, pontos depois de cada visita e aviso quando faltar 1 ou 2 visitas. Saem só depois que a Meta aprovar os modelos (Atendente IA → Modelos) e só para quem aceitou receber mensagens.</p></div>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">O cliente consulta o próprio saldo mandando <b>MEUS PONTOS</b> para o seu WhatsApp conectado.</p>
      {regraMudou && <Button className="mt-4 rounded-full" disabled={salvando} onClick={salvarRegra}>Salvar regra</Button>}
    </div>}

    {!ativa ? <div className="rounded-2xl border border-dashed border-border py-12 text-center text-muted-foreground"><Gift className="mx-auto mb-3 h-9 w-9" /><p className="font-medium text-foreground">Recompense quem volta sempre</p><p className="mt-1 text-sm">Ative para ver os pontos de cada cliente.</p><Button className="mt-4 rounded-full" disabled={salvando} onClick={() => alternar(true)}>Ativar fidelidade</Button></div> : isError ? <p role="alert" className="text-destructive">Não foi possível carregar os pontos.</p> : isPending ? <p role="status" className="text-muted-foreground">Carregando pontos...</p> : <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[["Pontos distribuídos", String(total)], ["Clientes com pontos", String(comPontos.length)], ["Média por cliente", comPontos.length ? (total / comPontos.length).toFixed(1).replace(".", ",") : "0"], ["Cliente destaque", comPontos[0] ? `${comPontos[0].nome.split(" ")[0]} · ${comPontos[0].pontos}` : "—"]].map(([t, v]) => (
          <div key={t} className="rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-soft)]"><p className="text-xs text-muted-foreground">{t}</p><p className="mt-1 truncate font-display text-xl font-bold">{v}</p></div>
        ))}
      </div>

      {comPontos.length > 0 && <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]">
        <p className="mb-3 flex items-center gap-2 font-medium"><Trophy className="h-4 w-4 text-brand" /> Top 10</p>
        <ol className="space-y-2.5">
          {comPontos.slice(0, 10).map((c, i) => (
            <li key={c.cliente_id} className="flex items-center gap-3 text-sm">
              <span className="w-6 text-center">{MEDALHA[i] ?? <span className="text-muted-foreground">{i + 1}</span>}</span>
              <div className="min-w-0 flex-1">
                <div className="flex justify-between gap-2"><span className="truncate font-medium">{c.nome}</span><span className="font-semibold text-brand">{c.pontos}</span></div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-brand" style={{ width: `${(c.pontos / max) * 100}%` }} /></div>
              </div>
            </li>
          ))}
        </ol>
      </div>}

      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1 sm:max-w-md"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input aria-label="Buscar clientes na fidelidade" placeholder="Nome ou WhatsApp" value={busca} onChange={(e) => setBusca(e.target.value)} className="pl-9" /></div>
        <select aria-label="Ordenar fidelidade" className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={ordem} onChange={(e) => setOrdem(e.target.value as typeof ordem)}>
          <option value="pontos">Mais pontos</option><option value="nome">Nome</option>
        </select>
      </div>
      <ul className="divide-y divide-border rounded-2xl border border-border bg-card shadow-[var(--shadow-soft)]">
        {lista.map((c) => (
          <li key={c.cliente_id} className="flex items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1"><p className="truncate font-medium">{c.nome}</p><p className="text-xs text-muted-foreground">{formatarTelefone(c.whatsapp)}</p></div>
            {progresso(c.pontos, meta).faltam === 0 && <span className="hidden rounded-full bg-success/15 px-2 py-0.5 text-xs sm:inline">Troca disponível</span>}
            <button type="button" onClick={() => setAberto(c)} aria-label={`Ver fidelidade de ${c.nome}`} className="rounded-full bg-brand/10 px-2.5 py-1 text-sm font-semibold text-brand hover:bg-brand/20">{c.pontos} pts</button>
            {c.whatsapp && <Button size="icon" variant="ghost" aria-label={`Avisar ${c.nome} dos pontos`} asChild><a href={zap(c)} target="_blank" rel="noopener noreferrer"><MessageCircle className="h-4 w-4" /></a></Button>}
          </li>
        ))}
        {!lista.length && <li className="p-8 text-center text-muted-foreground">Nenhum cliente encontrado.</li>}
      </ul>
    </>}
    <Dialog open={!!aberto} onOpenChange={(v) => !v && setAberto(null)}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>{aberto?.nome}</DialogTitle></DialogHeader>
        {aberto && <FidelidadeCliente clienteId={aberto.cliente_id} whatsapp={aberto.whatsapp} />}
      </DialogContent>
    </Dialog>
  </section>;
}
