import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Gift, History } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/lib/tenant";
import { META_PADRAO, RECOMPENSA_PADRAO, progresso } from "@/lib/fidelidade";

/** Saldo, troca e histórico de trocas de um cliente (ficha do cliente). */
export function FidelidadeCliente({ clienteId, whatsapp }: { clienteId: string; whatsapp: string }) {
  const { barbearia } = useTenant();
  const qc = useQueryClient();
  const meta = barbearia.fidelidade_meta ?? META_PADRAO;
  const recompensa = barbearia.fidelidade_recompensa ?? RECOMPENSA_PADRAO;
  const [servico, setServico] = useState("");
  const [trocando, setTrocando] = useState(false);
  const saldos = useQuery({
    queryKey: ["fidelidade_saldos", barbearia.id], enabled: !!barbearia.fidelidade_ativa,
    queryFn: async () => { const r = await supabase.rpc("fidelidade_saldos"); if (r.error) throw r.error; return r.data; },
  });
  const historico = useQuery({
    queryKey: ["fidelidade_resgates", barbearia.id, whatsapp], enabled: !!barbearia.fidelidade_ativa,
    queryFn: async () => {
      const r = await supabase.from("fidelidade_resgates").select("id,pontos,recompensa,servico_nome,created_at")
        .eq("barbearia_id", barbearia.id).eq("whatsapp", whatsapp).order("created_at", { ascending: false }).limit(20);
      if (r.error) throw r.error; return r.data;
    },
  });
  const servicos = useQuery({
    queryKey: ["servicos_nomes", barbearia.id],
    queryFn: async () => { const r = await supabase.from("servicos").select("id,nome").eq("barbearia_id", barbearia.id).order("nome"); if (r.error) throw r.error; return r.data; },
  });
  if (!barbearia.fidelidade_ativa) return null;
  const linha = saldos.data?.find((s) => s.cliente_id === clienteId);
  const saldo = Number(linha?.saldo ?? 0);
  const p = progresso(saldo, meta);

  const trocar = async () => {
    if (trocando) return;
    setTrocando(true);
    try {
      const { error } = await supabase.rpc("resgatar_fidelidade", { _cliente_id: clienteId, ...(servico ? { _servico_id: servico } : {}) });
      if (error) throw error;
      toast.success(`Troca registrada: ${recompensa}`);
      setServico("");
      await Promise.all([qc.invalidateQueries({ queryKey: ["fidelidade_saldos"] }), qc.invalidateQueries({ queryKey: ["fidelidade_resgates"] })]);
    } catch (e) { toast.error((e as { message?: string }).message ?? "Não foi possível registrar a troca."); }
    finally { setTrocando(false); }
  };

  return (
    <div className="rounded-xl border border-border p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 font-medium"><Gift className="h-4 w-4 text-brand" /> Fidelidade</p>
        <span className="rounded-full bg-brand/10 px-2.5 py-0.5 text-sm font-semibold text-brand">{saldo} pts</span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-brand" style={{ width: `${p.pct}%` }} /></div>
      <p className="mt-1.5 text-xs text-muted-foreground">
        {p.faltam === 0 ? `Pode trocar ${meta} pontos por ${recompensa}.` : `Faltam ${p.faltam} para ${recompensa}.`}
        {linha ? ` Ganhou ${linha.ganhos}, trocou ${linha.resgatados}.` : ""}
      </p>
      {p.faltam === 0 && (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <select aria-label="Serviço da troca" className="h-9 flex-1 rounded-md border border-input bg-background px-2 text-sm" value={servico} onChange={(e) => setServico(e.target.value)}>
            <option value="">Serviço (opcional)</option>
            {(servicos.data ?? []).map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
          </select>
          <Button size="sm" className="rounded-full" disabled={trocando} onClick={trocar}>{trocando ? "Registrando..." : `Trocar ${meta} pontos`}</Button>
        </div>
      )}
      <div className="mt-3">
        <p className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><History className="h-3.5 w-3.5" /> Histórico de trocas</p>
        {historico.isError ? <p className="text-xs text-destructive">Não foi possível carregar o histórico.</p>
          : !(historico.data ?? []).length ? <p className="text-xs text-muted-foreground">Nenhuma troca ainda.</p>
          : <ul className="space-y-1">{historico.data!.map((h) => (
            <li key={h.id} className="flex justify-between gap-2 text-xs">
              <span className="truncate">{h.servico_nome ?? h.recompensa}</span>
              <span className="shrink-0 text-muted-foreground">−{h.pontos} · {new Date(h.created_at).toLocaleDateString("pt-BR", { timeZone: barbearia.fuso ?? "America/Fortaleza" })}</span>
            </li>))}</ul>}
      </div>
    </div>
  );
}
