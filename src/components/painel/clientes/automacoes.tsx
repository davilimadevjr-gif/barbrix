import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Campo } from "@/components/painel/form-dialog";
import { supabase } from "@/integrations/supabase/client";
import { AUTOMACOES, montarTexto, type TipoAutomacao } from "@/lib/automacoes";
import { formatarTelefone } from "@/lib/telefone";

interface Config { tipo: TipoAutomacao; ativo: boolean; dias: number; texto: string; janela_inicio: number; janela_fim: number; intervalo_dias: number }
const STATUS: Record<string, string> = { enviando: "Enviando", aceita: "Enviada", sent: "Enviada", delivered: "Entregue", read: "Lida", failed: "Falhou", falhou: "Falhou" };

export function Automacoes({ barbeariaId, fuso }: { barbeariaId: string; fuso: string }) {
  const qc = useQueryClient();
  const { data: salvas } = useQuery({
    queryKey: ["automacoes", barbeariaId],
    queryFn: async () => (await supabase.from("automacoes").select("*").eq("barbearia_id", barbeariaId)).data ?? [],
  });
  const { data: envios } = useQuery({
    queryKey: ["automacao_envios", barbeariaId],
    queryFn: async () => (await supabase.from("automacao_envios").select("id, tipo, telefone, texto, status, erro, created_at")
      .eq("barbearia_id", barbeariaId).order("created_at", { ascending: false }).limit(50)).data ?? [],
  });
  const [cfg, setCfg] = useState<Config[]>([]);
  useEffect(() => {
    if (!salvas) return;
    setCfg(AUTOMACOES.map((a) => {
      const s = salvas.find((x) => x.tipo === a.tipo);
      return s ? { ...s, tipo: a.tipo } as Config : { tipo: a.tipo, ativo: false, dias: a.dias, texto: a.texto, janela_inicio: 9, janela_fim: 20, intervalo_dias: 7 };
    }));
  }, [salvas]);
  const set = (tipo: TipoAutomacao, p: Partial<Config>) => setCfg((l) => l.map((c) => (c.tipo === tipo ? { ...c, ...p } : c)));

  const salvar = async (c: Config) => {
    if (c.janela_fim <= c.janela_inicio) { toast.error("O fim da janela precisa ser depois do início."); return; }
    if (!c.texto.trim()) { toast.error("Escreva o texto da mensagem."); return; }
    const { error } = await supabase.from("automacoes").upsert({ ...c, barbearia_id: barbeariaId, updated_at: new Date().toISOString() });
    if (error) { toast.error("Não foi possível salvar."); return; }
    toast.success("Automação salva");
    qc.invalidateQueries({ queryKey: ["automacoes", barbeariaId] });
  };

  return (
    <div className="space-y-6">
      <p className="rounded-xl border border-border bg-muted/40 p-4 text-sm text-muted-foreground">
        As mensagens saem pelo WhatsApp conectado, usando o modelo <b>barbrix_mensagem</b>, que precisa estar aprovado pela Meta
        (veja em Atendente IA). Só recebem clientes com consentimento registrado e que não responderam <b>PARAR</b>.
        Variáveis: <code>{"{nome}"}</code>, <code>{"{dias}"}</code>, <code>{"{barbeiro}"}</code>. Horário: {fuso.replace("America/", "")}.
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        {cfg.map((c) => {
          const def = AUTOMACOES.find((a) => a.tipo === c.tipo)!;
          return (
            <div key={c.tipo} className="space-y-3 rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-display font-semibold">{def.nome}</p>
                  <p className="text-xs text-muted-foreground">{def.descricao}</p>
                </div>
                <Switch checked={c.ativo} aria-label={`Ligar ${def.nome}`} onCheckedChange={(v) => set(c.tipo, { ativo: v })} />
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {c.tipo !== "aniversario" && (
                  <Campo label={def.rotuloDias}>
                    <Input type="number" min={1} max={365} value={c.dias} onChange={(e) => set(c.tipo, { dias: Number(e.target.value) || 1 })} />
                  </Campo>
                )}
                <Campo label="Das (h)">
                  <Input type="number" min={0} max={23} value={c.janela_inicio} onChange={(e) => set(c.tipo, { janela_inicio: Number(e.target.value) })} />
                </Campo>
                <Campo label="Até (h)">
                  <Input type="number" min={1} max={24} value={c.janela_fim} onChange={(e) => set(c.tipo, { janela_fim: Number(e.target.value) })} />
                </Campo>
                <Campo label="1 msg a cada (dias)">
                  <Input type="number" min={1} max={365} value={c.intervalo_dias} onChange={(e) => set(c.tipo, { intervalo_dias: Number(e.target.value) || 1 })} />
                </Campo>
              </div>
              <Campo label="Texto">
                <Textarea maxLength={500} rows={3} value={c.texto} onChange={(e) => set(c.tipo, { texto: e.target.value })} />
              </Campo>
              <p className="text-xs text-muted-foreground">
                Prévia: Olá, João! Uma mensagem da barbearia para você: {montarTexto(c.texto, { nome: "João", dias: c.dias, barbeiro: "Carlos" })} Se não quiser mais receber mensagens como esta, responda PARAR.
              </p>
              <Button size="sm" className="rounded-full" onClick={() => salvar(c)}>Salvar</Button>
            </div>
          );
        })}
      </div>
      <div className="rounded-2xl border border-border bg-card shadow-[var(--shadow-soft)]">
        <p className="border-b border-border px-5 py-3 font-medium">Histórico de envios</p>
        <ul className="divide-y divide-border text-sm">
          {(envios ?? []).map((e) => (
            <li key={e.id} className="flex flex-wrap items-start justify-between gap-2 px-5 py-3">
              <div className="min-w-0">
                <p className="font-medium">{AUTOMACOES.find((a) => a.tipo === e.tipo)?.nome ?? e.tipo} · {formatarTelefone(e.telefone)}</p>
                <p className="truncate text-xs text-muted-foreground">{e.texto}</p>
                {e.erro && <p className="text-xs text-destructive">{e.erro}</p>}
              </div>
              <div className="text-right text-xs text-muted-foreground">
                <p>{STATUS[e.status] ?? e.status}</p>
                <p>{new Date(e.created_at).toLocaleString("pt-BR", { timeZone: fuso, dateStyle: "short", timeStyle: "short" })}</p>
              </div>
            </li>
          ))}
          {!envios?.length && <li className="px-5 py-8 text-center text-muted-foreground">Nenhum envio ainda.</li>}
        </ul>
      </div>
    </div>
  );
}
