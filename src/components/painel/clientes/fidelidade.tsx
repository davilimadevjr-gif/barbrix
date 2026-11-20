import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Gift, Search } from "lucide-react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/lib/tenant";
import { formatarTelefone } from "@/lib/telefone";

export function Fidelidade() {
  const { barbearia, recarregar } = useTenant();
  const [salvando, setSalvando] = useState(false);
  const [busca, setBusca] = useState("");
  const ativa = barbearia.fidelidade_ativa ?? false;
  const { data, isPending, isError } = useQuery({
    queryKey: ["fidelidade", barbearia.id, ativa], enabled: ativa,
    queryFn: async () => { const r = await supabase.rpc("painel_fidelidade"); if (r.error) throw r.error; return r.data; },
  });
  const lista = (data ?? []).filter(c => c.nome.toLowerCase().includes(busca.toLowerCase()) || (busca.replace(/\D/g, "") !== "" && c.whatsapp.includes(busca.replace(/\D/g, ""))));
  return <section className="space-y-5">
    <div className="flex items-center justify-between gap-4 border-b border-border pb-5">
      <div><h2 className="flex items-center gap-2 font-display text-xl font-semibold"><Gift className="h-5 w-5 text-brand" /> Fidelidade</h2><p className="mt-1 text-sm text-muted-foreground">{ativa ? "Ativa" : "Desativada"} · 1 ponto por atendimento concluído</p></div>
      <Switch aria-label="Ativar fidelidade" checked={ativa} disabled={salvando} onCheckedChange={async v => {
        setSalvando(true);
        try { const { error } = await supabase.rpc("configurar_fidelidade", { _ativa: v }); if (error) throw error; await recarregar(); toast.success(v ? "Fidelidade ativada" : "Fidelidade desativada"); } catch { toast.error("Não foi possível alterar a fidelidade."); } finally { setSalvando(false); }
      }} />
    </div>
    {!ativa ? <div className="py-10 text-center text-muted-foreground"><Gift className="mx-auto mb-3 h-9 w-9" /><p>Fidelidade desativada</p><p className="mt-1 text-sm">O histórico dos clientes permanece salvo.</p></div> : <>
      <div className="grid gap-4 sm:grid-cols-2"><div className="rounded-lg border border-border bg-card p-5"><p className="text-sm text-muted-foreground">Pontos dos clientes</p><p className="mt-2 font-display text-3xl font-semibold">{(data ?? []).reduce((s, c) => s + Number(c.pontos), 0)}</p></div><div className="rounded-lg border border-border bg-card p-5"><p className="text-sm text-muted-foreground">Clientes com pontos</p><p className="mt-2 font-display text-3xl font-semibold">{(data ?? []).filter(c => Number(c.pontos) > 0).length}</p></div></div>
      <p className="text-xs text-muted-foreground">Atendimentos concluídos desde a primeira ativação. Desativar oculta a fidelidade sem apagar o histórico.</p>
      <div className="relative max-w-md"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input aria-label="Buscar clientes na fidelidade" placeholder="Nome ou WhatsApp" value={busca} onChange={e => setBusca(e.target.value)} className="pl-9" /></div>
      {isError ? <p role="alert" className="text-destructive">Não foi possível carregar os pontos.</p> : isPending ? <p role="status">Carregando pontos...</p> : <div className="overflow-x-auto rounded-lg border border-border"><table className="w-full text-sm"><thead className="bg-muted text-left"><tr><th className="p-4">Cliente</th><th className="p-4 text-right">Pontos</th></tr></thead><tbody className="divide-y divide-border">{lista.map(c => <tr key={c.cliente_id}><td className="p-4"><p className="font-medium">{c.nome}</p><p className="text-xs text-muted-foreground">{formatarTelefone(c.whatsapp)}</p></td><td className="p-4 text-right font-semibold text-brand">{c.pontos}</td></tr>)}{!lista.length && <tr><td colSpan={2} className="p-8 text-center text-muted-foreground">Nenhum cliente encontrado.</td></tr>}</tbody></table></div>}
    </>}
  </section>;
}