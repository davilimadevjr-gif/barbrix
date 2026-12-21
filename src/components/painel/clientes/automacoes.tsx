import { ROTULO_FIDELIDADE } from "@/lib/fidelidade";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Cake, CheckCircle2, ChevronDown, Clock, HeartHandshake, MessageSquareWarning, RotateCcw, Star } from "lucide-react";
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
const GRUPO: Record<string, "enviada" | "entregue" | "lida" | "falha"> = { enviando: "enviada", aceita: "enviada", sent: "enviada", delivered: "entregue", read: "lida", failed: "falha", falhou: "falha" };
const ICONE: Record<TipoAutomacao, typeof Clock> = { retorno: RotateCcw, aniversario: Cake, pos_atendimento: Star, reativacao: HeartHandshake };
const VARS = [["{nome}", "Nome"], ["{dias}", "Dias"], ["{barbeiro}", "Profissional"]] as const;

function resumoFrase(c: Config) {
  const janela = `das ${c.janela_inicio}h às ${c.janela_fim}h`;
  if (c.tipo === "aniversario") return `Envia no dia do aniversário, ${janela}.`;
  if (c.tipo === "pos_atendimento") return `Envia ${c.dias} h depois do atendimento, ${janela}.`;
  return `Envia após ${c.dias} dias sem vir, ${janela}, no máximo 1 a cada ${c.intervalo_dias} dias.`;
}

export function Automacoes({ barbeariaId, fuso }: { barbeariaId: string; fuso: string }) {
  const qc = useQueryClient();
  const { data: salvas } = useQuery({
    queryKey: ["automacoes", barbeariaId],
    queryFn: async () => (await supabase.from("automacoes").select("*").eq("barbearia_id", barbeariaId)).data ?? [],
  });
  const { data: envios } = useQuery({
    queryKey: ["automacao_envios", barbeariaId],
    queryFn: async () => (await supabase.from("automacao_envios").select("id, tipo, telefone, texto, status, erro, created_at")
      .eq("barbearia_id", barbeariaId).order("created_at", { ascending: false }).limit(100)).data ?? [],
  });
  const { data: modelo } = useQuery({
    queryKey: ["modelo_mensagem", barbeariaId],
    queryFn: async () => (await supabase.from("whatsapp_modelos").select("status, motivo").eq("barbearia_id", barbeariaId).eq("nome", "barbrix_mensagem").maybeSingle()).data,
  });
  const [cfg, setCfg] = useState<Config[]>([]);
  const [original, setOriginal] = useState<Config[]>([]);
  const [aberta, setAberta] = useState<TipoAutomacao | null>(null);
  const [fTipo, setFTipo] = useState("todos");
  const [fStatus, setFStatus] = useState("todos");
  const refs = useRef<Record<string, HTMLTextAreaElement | null>>({});

  useEffect(() => {
    if (!salvas) return;
    const l = AUTOMACOES.map((a) => {
      const s = salvas.find((x) => x.tipo === a.tipo);
      return s ? { tipo: a.tipo, ativo: s.ativo, dias: s.dias, texto: s.texto, janela_inicio: s.janela_inicio, janela_fim: s.janela_fim, intervalo_dias: s.intervalo_dias }
        : { tipo: a.tipo, ativo: false, dias: a.dias, texto: a.texto, janela_inicio: 9, janela_fim: 20, intervalo_dias: 7 };
    });
    setCfg(l); setOriginal(l);
  }, [salvas]);
  const set = (tipo: TipoAutomacao, p: Partial<Config>) => setCfg((l) => l.map((c) => (c.tipo === tipo ? { ...c, ...p } : c)));
  const mudou = (c: Config) => JSON.stringify(c) !== JSON.stringify(original.find((o) => o.tipo === c.tipo));

  const salvar = async (c: Config) => {
    if (c.janela_fim <= c.janela_inicio) { toast.error("O fim da janela precisa ser depois do início."); return false; }
    if (!c.texto.trim()) { toast.error("Escreva o texto da mensagem."); return false; }
    const { error } = await supabase.from("automacoes").upsert({ ...c, barbearia_id: barbeariaId, updated_at: new Date().toISOString() });
    if (error) { toast.error("Não foi possível salvar."); return false; }
    toast.success("Automação salva");
    qc.invalidateQueries({ queryKey: ["automacoes", barbeariaId] });
    return true;
  };
  const inserir = (c: Config, v: string) => {
    const el = refs.current[c.tipo];
    const pos = el?.selectionStart ?? c.texto.length;
    set(c.tipo, { texto: (c.texto.slice(0, pos) + v + c.texto.slice(pos)).slice(0, 500) });
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(pos + v.length, pos + v.length); });
  };

  const contadores = useMemo(() => {
    const r = { enviada: 0, entregue: 0, lida: 0, falha: 0 };
    for (const e of envios ?? []) { const g = GRUPO[e.status]; if (g) r[g]++; }
    return r;
  }, [envios]);
  const historico = (envios ?? []).filter((e) => (fTipo === "todos" || e.tipo === fTipo) && (fStatus === "todos" || GRUPO[e.status] === fStatus));
  const aprovado = modelo?.status === "APPROVED";

  return (
    <div className="space-y-6">
      <div className={`flex flex-col gap-3 rounded-2xl border p-4 text-sm sm:flex-row sm:items-center sm:justify-between ${aprovado ? "border-success/40 bg-success/10" : "border-warning/40 bg-warning/10"}`}>
        <div className="flex items-start gap-3">
          {aprovado ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" /> : <MessageSquareWarning className="mt-0.5 h-5 w-5 shrink-0 text-warning" />}
          <div>
            <p className="font-medium">{aprovado ? "WhatsApp pronto para enviar" : modelo ? "Modelo de mensagem aguardando a Meta" : "WhatsApp ainda não conectado"}</p>
            <p className="text-xs text-muted-foreground">
              {aprovado ? "As mensagens ligadas saem automaticamente." : modelo?.status === "REJECTED" ? `Modelo recusado${modelo.motivo ? `: ${modelo.motivo}` : ""}.` : "Enquanto isso, nenhuma mensagem automática é enviada."}
              {" "}Só recebem clientes com consentimento que não responderam PARAR. Horário: {fuso.replace("America/", "")}.
            </p>
          </div>
        </div>
        {!aprovado && <Button asChild size="sm" variant="outline" className="shrink-0 rounded-full"><Link to="/painel/atendente">Abrir Atendente IA</Link></Button>}
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        {cfg.map((c) => {
          const def = AUTOMACOES.find((a) => a.tipo === c.tipo)!;
          const Icone = ICONE[c.tipo];
          const aberto = aberta === c.tipo;
          return (
            <div key={c.tipo} className="rounded-2xl border border-border bg-card shadow-[var(--shadow-soft)]">
              <div className="flex items-start gap-3 p-4">
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${c.ativo ? "bg-brand/15 text-brand" : "bg-muted text-muted-foreground"}`}><Icone className="h-5 w-5" /></span>
                <div className="min-w-0 flex-1">
                  <p className="font-display font-semibold">{def.nome} <span className={`ml-1 rounded-full px-2 py-0.5 text-[11px] font-normal ${c.ativo ? "bg-success/15" : "bg-muted text-muted-foreground"}`}>{c.ativo ? "Ligada" : "Desligada"}</span></p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{resumoFrase(c)}</p>
                </div>
                <Switch checked={c.ativo} aria-label={`Ligar ${def.nome}`} onCheckedChange={(v) => { const n = { ...c, ativo: v }; set(c.tipo, { ativo: v }); void salvar(n); }} />
              </div>
              <button type="button" onClick={() => setAberta(aberto ? null : c.tipo)} className="flex w-full items-center justify-between border-t border-border px-4 py-2.5 text-sm font-medium hover:bg-muted/40">
                {aberto ? "Fechar" : "Editar mensagem e horários"} <ChevronDown className={`h-4 w-4 transition ${aberto ? "rotate-180" : ""}`} />
              </button>
              {aberto && (
                <div className="space-y-3 border-t border-border p-4">
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {c.tipo !== "aniversario" && (
                      <Campo label={def.rotuloDias}><Input type="number" min={1} max={365} value={c.dias} onChange={(e) => set(c.tipo, { dias: Number(e.target.value) || 1 })} /></Campo>
                    )}
                    <Campo label="Das (h)"><Input type="number" min={0} max={23} value={c.janela_inicio} onChange={(e) => set(c.tipo, { janela_inicio: Number(e.target.value) })} /></Campo>
                    <Campo label="Até (h)"><Input type="number" min={1} max={24} value={c.janela_fim} onChange={(e) => set(c.tipo, { janela_fim: Number(e.target.value) })} /></Campo>
                    <Campo label="1 msg a cada (dias)"><Input type="number" min={1} max={365} value={c.intervalo_dias} onChange={(e) => set(c.tipo, { intervalo_dias: Number(e.target.value) || 1 })} /></Campo>
                  </div>
                  <Campo label={`Texto (${c.texto.length}/500)`}>
                    <Textarea ref={(el) => { refs.current[c.tipo] = el; }} maxLength={500} rows={3} value={c.texto} onChange={(e) => set(c.tipo, { texto: e.target.value })} />
                  </Campo>
                  <div className="flex flex-wrap gap-2">
                    <span className="text-xs text-muted-foreground">Inserir:</span>
                    {VARS.map(([v, t]) => <button key={v} type="button" onClick={() => inserir(c, v)} className="rounded-full border border-border px-2.5 py-0.5 text-xs hover:bg-muted">+ {t}</button>)}
                  </div>
                  <div className="rounded-xl bg-muted/50 p-3">
                    <p className="mb-1.5 text-[11px] text-muted-foreground">Prévia no WhatsApp</p>
                    <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-card p-3 text-sm shadow-sm">
                      Olá, João! Uma mensagem para você: {montarTexto(c.texto, { nome: "João", dias: c.dias, barbeiro: "Carlos" })} Se não quiser mais receber mensagens como esta, responda PARAR.
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" className="rounded-full" disabled={!mudou(c)} onClick={async () => { if (await salvar(c)) setAberta(null); }}>Salvar</Button>
                    {mudou(c) && <Button size="sm" variant="ghost" className="rounded-full" onClick={() => setCfg((l) => l.map((x) => x.tipo === c.tipo ? original.find((o) => o.tipo === c.tipo)! : x))}>Descartar</Button>}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="rounded-2xl border border-border bg-card shadow-[var(--shadow-soft)]">
        <div className="space-y-3 border-b border-border px-4 py-3 sm:px-5">
          <p className="font-medium">Histórico de envios</p>
          <div className="grid grid-cols-4 gap-2 text-center">
            {([["enviada", "Enviadas"], ["entregue", "Entregues"], ["lida", "Lidas"], ["falha", "Falhas"]] as const).map(([k, t]) => (
              <button key={k} type="button" onClick={() => setFStatus(fStatus === k ? "todos" : k)} className={`rounded-xl border p-2 ${fStatus === k ? "border-brand" : "border-border"}`}>
                <p className={`font-display text-lg font-bold ${k === "falha" && contadores.falha ? "text-destructive" : ""}`}>{contadores[k]}</p>
                <p className="text-[11px] text-muted-foreground">{t}</p>
              </button>
            ))}
          </div>
          <select aria-label="Tipo de mensagem" className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm sm:w-auto" value={fTipo} onChange={(e) => setFTipo(e.target.value)}>
            <option value="todos">Todos os tipos</option>
            {AUTOMACOES.map((a) => <option key={a.tipo} value={a.tipo}>{a.nome}</option>)}
            <option value="lembrete_programado">Lembrete programado</option>
          </select>
        </div>
        <ul className="divide-y divide-border text-sm">
          {historico.map((e) => (
            <li key={e.id} className="flex items-start justify-between gap-3 px-4 py-3 sm:px-5">
              <div className="min-w-0">
                <p className="font-medium">{AUTOMACOES.find((a) => a.tipo === e.tipo)?.nome ?? ROTULO_FIDELIDADE[e.tipo as keyof typeof ROTULO_FIDELIDADE] ?? (e.tipo === "lembrete_programado" ? "Lembrete programado" : e.tipo)} · {formatarTelefone(e.telefone)}</p>
                <p className="line-clamp-2 text-xs text-muted-foreground">{e.texto}</p>
                {e.erro && <p className="text-xs text-destructive">{e.erro}</p>}
              </div>
              <div className="shrink-0 text-right text-xs text-muted-foreground">
                <p className={GRUPO[e.status] === "falha" ? "text-destructive" : ""}>{STATUS[e.status] ?? e.status}</p>
                <p>{new Date(e.created_at).toLocaleString("pt-BR", { timeZone: fuso, dateStyle: "short", timeStyle: "short" })}</p>
              </div>
            </li>
          ))}
          {!historico.length && <li className="px-5 py-8 text-center text-muted-foreground">Nenhum envio{envios?.length ? " com esses filtros" : " ainda"}.</li>}
        </ul>
      </div>
    </div>
  );
}
