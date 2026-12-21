import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { BellRing, Pause, Pencil, Play, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Campo, ConfirmDialog, FormDialog } from "@/components/painel/form-dialog";
import { supabase } from "@/integrations/supabase/client";
import { montarTexto } from "@/lib/automacoes";
import { DIAS_SEMANA, FREQUENCIAS, HORARIOS, TEXTO_PADRAO, agoraParede, paredeBR, proximoLembrete, resumoLembrete, type Frequencia } from "@/lib/lembretes-programados";
import { formatarTelefone } from "@/lib/telefone";
import type { Cliente } from "@/lib/tipos";

export interface Lembrete {
  id: string; cliente_id: string; frequencia: string; dia_semana: number | null; dia_mes: number | null; hora: string;
  texto: string; ativo: boolean; proximo_envio: string; ultimo_envio: string | null;
  clientes: { nome: string; whatsapp: string; optout: boolean; consentimento_em: string | null } | null;
}

const chave = (barbeariaId: string) => ["lembretes_programados", barbeariaId];
const quando = (iso: string, fuso: string) => new Date(iso).toLocaleString("pt-BR", { timeZone: fuso, weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const selectCls = "block h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground";

export function useLembretes(barbeariaId: string) {
  return useQuery({
    queryKey: chave(barbeariaId),
    queryFn: async () => {
      const { data, error } = await supabase.from("lembretes_programados")
        .select("id, cliente_id, frequencia, dia_semana, dia_mes, hora, texto, ativo, proximo_envio, ultimo_envio, clientes(nome, whatsapp, optout, consentimento_em)")
        .eq("barbearia_id", barbeariaId).order("ativo", { ascending: false }).order("proximo_envio").limit(500);
      if (error) throw error;
      return (data ?? []) as unknown as Lembrete[];
    },
  });
}

/** Formulário para criar ou editar um lembrete. `cliente` fixa o cliente (vindo da ficha). */
export function DialogLembrete({ aberto, aoFechar, barbeariaId, fuso, clientes, cliente, editando }: {
  aberto: boolean; aoFechar: () => void; barbeariaId: string; fuso: string; clientes: Cliente[]; cliente?: Cliente | null; editando?: Lembrete | null;
}) {
  const qc = useQueryClient();
  const [clienteId, setClienteId] = useState("");
  const [busca, setBusca] = useState("");
  const [freq, setFreq] = useState<Frequencia>("mensal");
  const [diaSemana, setDiaSemana] = useState(1);
  const [diaMes, setDiaMes] = useState(1);
  const [hora, setHora] = useState("10:00");
  const [texto, setTexto] = useState(TEXTO_PADRAO);

  useEffect(() => {
    if (!aberto) return;
    setBusca("");
    setClienteId(editando?.cliente_id ?? cliente?.id ?? "");
    setFreq((editando?.frequencia as Frequencia | undefined) ?? "mensal");
    setDiaSemana(editando?.dia_semana ?? 1);
    setDiaMes(editando?.dia_mes ?? Number(agoraParede(fuso).slice(8, 10)));
    setHora(editando?.hora.slice(0, 5) ?? "10:00");
    setTexto(editando?.texto ?? TEXTO_PADRAO);
  }, [aberto, editando, cliente, fuso]);

  const escolhido = clientes.find((c) => c.id === clienteId);
  const achados = useMemo(() => {
    const q = busca.trim().toLowerCase(); const dig = q.replace(/\D/g, "");
    if (!q) return [];
    return clientes.filter((c) => c.nome.toLowerCase().includes(q) || (dig.length >= 3 && c.whatsapp.includes(dig))).slice(0, 6);
  }, [busca, clientes]);
  const semEnvio = escolhido ? (escolhido.optout ? "Este cliente respondeu PARAR e não recebe mensagens." : !escolhido.consentimento_em ? "Este cliente ainda não autorizou receber mensagens." : null) : null;
  const proximo = paredeBR(proximoLembrete(freq, diaSemana, diaMes, hora, agoraParede(fuso)));

  const salvar = async () => {
    if (!clienteId) { toast.error("Escolha o cliente."); return; }
    if (!texto.trim()) { toast.error("Escreva a mensagem."); return; }
    const dados = { frequencia: freq, dia_semana: freq === "mensal" ? null : diaSemana, dia_mes: freq === "mensal" ? diaMes : null, hora, texto: texto.trim() };
    const { error } = editando
      ? await supabase.from("lembretes_programados").update(dados).eq("id", editando.id)
      : await supabase.from("lembretes_programados").insert({ ...dados, barbearia_id: barbeariaId, cliente_id: clienteId });
    if (error) { toast.error(error.code === "23505" ? "Este cliente já tem um lembrete ativo. Edite ou pause o atual." : "Não foi possível salvar o lembrete."); return; }
    toast.success(editando ? "Lembrete atualizado" : "Lembrete programado");
    await qc.invalidateQueries({ queryKey: chave(barbeariaId) });
    aoFechar();
  };

  return (
    <FormDialog open={aberto} onOpenChange={(v) => !v && aoFechar()} titulo={editando ? "Editar lembrete" : "Programar lembrete"}
      descricao="O cliente recebe a mensagem pelo WhatsApp na frequência escolhida." onSubmit={salvar} submitLabel={editando ? "Salvar" : "Programar"}>
      <Campo label="Cliente">
        {escolhido ? (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-2">
            <div className="min-w-0"><p className="truncate text-sm font-medium">{escolhido.nome}</p><p className="text-xs text-muted-foreground">{formatarTelefone(escolhido.whatsapp)}</p></div>
            {!editando && !cliente && <Button type="button" variant="ghost" size="sm" onClick={() => setClienteId("")}>Trocar</Button>}
          </div>
        ) : (
          <div className="space-y-2">
            <Input aria-label="Buscar cliente" placeholder="Digite o nome ou o WhatsApp" value={busca} onChange={(e) => setBusca(e.target.value)} />
            {busca.trim() && (
              <ul className="max-h-48 overflow-y-auto rounded-xl border border-border">
                {achados.map((c) => (
                  <li key={c.id}><button type="button" onClick={() => setClienteId(c.id)} className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-muted">
                    <span className="min-w-0 truncate">{c.nome}</span><span className="shrink-0 text-xs text-muted-foreground">{formatarTelefone(c.whatsapp)}</span>
                  </button></li>
                ))}
                {!achados.length && <li className="px-3 py-3 text-sm text-muted-foreground">Nenhum cliente encontrado.</li>}
              </ul>
            )}
          </div>
        )}
      </Campo>
      {semEnvio && <p className="rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-xs">{semEnvio} O lembrete fica salvo, mas não é enviado.</p>}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Campo label="Frequência">
          <select aria-label="Frequência" className={selectCls} value={freq} onChange={(e) => setFreq(e.target.value as Frequencia)}>
            {FREQUENCIAS.map((f) => <option key={f.valor} value={f.valor}>{f.nome}</option>)}
          </select>
        </Campo>
        {freq === "mensal" ? (
          <Campo label="Dia do mês">
            <select aria-label="Dia do mês" className={selectCls} value={diaMes} onChange={(e) => setDiaMes(Number(e.target.value))}>
              {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </Campo>
        ) : (
          <Campo label="Dia da semana">
            <select aria-label="Dia da semana" className={selectCls} value={diaSemana} onChange={(e) => setDiaSemana(Number(e.target.value))}>
              {DIAS_SEMANA.map((d, i) => <option key={d} value={i}>{d}</option>)}
            </select>
          </Campo>
        )}
        <Campo label="Horário">
          <select aria-label="Horário" className={selectCls} value={hora} onChange={(e) => setHora(e.target.value)}>
            {(HORARIOS.includes(hora) ? HORARIOS : [hora, ...HORARIOS]).map((h) => <option key={h} value={h}>{h}</option>)}
          </select>
        </Campo>
      </div>
      {freq === "mensal" && diaMes > 28 && <p className="text-xs text-muted-foreground">Nos meses mais curtos, o envio acontece no último dia do mês.</p>}
      <Campo label={`Mensagem (${texto.length}/500)`}>
        <Textarea aria-label="Mensagem" maxLength={500} rows={3} value={texto} onChange={(e) => setTexto(e.target.value)} />
      </Campo>
      <p className="text-xs text-muted-foreground">Use {"{nome}"} para o nome do cliente e {"{barbeiro}"} para o último profissional que atendeu.</p>
      <div className="rounded-xl bg-muted/50 p-3">
        <p className="mb-1.5 text-[11px] text-muted-foreground">Prévia no WhatsApp</p>
        <div className="max-w-[92%] rounded-2xl rounded-tl-sm bg-card p-3 text-sm shadow-sm">
          Olá, {(escolhido?.nome ?? "João").split(" ")[0]}! Uma mensagem para você: {montarTexto(texto, { nome: escolhido?.nome ?? "João", barbeiro: "Carlos" })} Se não quiser mais receber mensagens como esta, responda PARAR.
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Próximo envio: <span className="font-medium text-foreground">{proximo}</span></p>
      </div>
    </FormDialog>
  );
}

export function LembretesProgramados({ barbeariaId, fuso, clientes }: { barbeariaId: string; fuso: string; clientes: Cliente[] }) {
  const qc = useQueryClient();
  const { data: lista, isPending } = useLembretes(barbeariaId);
  const [aberto, setAberto] = useState(false);
  const [editando, setEditando] = useState<Lembrete | null>(null);
  const [excluir, setExcluir] = useState<Lembrete | null>(null);
  const recarregar = () => qc.invalidateQueries({ queryKey: chave(barbeariaId) });

  const alternar = async (l: Lembrete) => {
    const { error } = await supabase.from("lembretes_programados").update({ ativo: !l.ativo }).eq("id", l.id);
    if (error) { toast.error(error.code === "23505" ? "Este cliente já tem outro lembrete ativo." : "Não foi possível alterar o lembrete."); return; }
    toast.success(l.ativo ? "Lembrete pausado" : "Lembrete ativado"); void recarregar();
  };
  const remover = async () => {
    if (!excluir) return;
    const { error } = await supabase.from("lembretes_programados").delete().eq("id", excluir.id);
    if (error) { toast.error("Não foi possível excluir."); return; }
    toast.success("Lembrete excluído"); setExcluir(null); void recarregar();
  };

  return (
    <section className="rounded-2xl border border-border bg-card shadow-[var(--shadow-soft)]">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-border px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 font-display font-semibold"><BellRing className="h-4 w-4 shrink-0 text-brand" /> <span className="truncate">Lembretes programados</span></h2>
          <p className="text-xs text-muted-foreground">Mensagem que se repete para um cliente específico, toda semana, a cada 15 dias ou todo mês.</p>
        </div>
        <Button size="sm" className="shrink-0 rounded-full" onClick={() => { setEditando(null); setAberto(true); }}><Plus className="mr-1 h-4 w-4" /> Novo lembrete</Button>
      </div>
      <ul className="divide-y divide-border text-sm">
        {(lista ?? []).map((l) => {
          const fora = l.clientes?.optout ? "Cliente pediu para não receber" : !l.clientes?.consentimento_em ? "Cliente sem autorização" : null;
          return (
            <li key={l.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 px-4 py-3 sm:px-5">
              <div className="min-w-0">
                <p className="truncate font-medium">{l.clientes?.nome ?? "Cliente"}
                  <span className={`ml-2 rounded-full px-2 py-0.5 text-[11px] font-normal ${fora ? "bg-warning/15" : l.ativo ? "bg-success/15" : "bg-muted text-muted-foreground"}`}>{fora ?? (l.ativo ? "Ativo" : "Pausado")}</span>
                </p>
                <p className="text-xs text-muted-foreground">{resumoLembrete(l)}</p>
                <p className="line-clamp-2 text-xs text-muted-foreground">“{l.texto}”</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {l.ativo && !fora ? <>Próximo envio: <span className="text-foreground">{quando(l.proximo_envio, fuso)}</span></> : "Sem envio programado"}
                  {l.ultimo_envio && <> · Último: {quando(l.ultimo_envio, fuso)}</>}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Button variant="ghost" size="icon" aria-label={`${l.ativo ? "Pausar" : "Ativar"} lembrete de ${l.clientes?.nome ?? "cliente"}`} onClick={() => alternar(l)}>{l.ativo ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}</Button>
                <Button variant="ghost" size="icon" aria-label={`Editar lembrete de ${l.clientes?.nome ?? "cliente"}`} onClick={() => { setEditando(l); setAberto(true); }}><Pencil className="h-4 w-4" /></Button>
                <Button variant="ghost" size="icon" aria-label={`Excluir lembrete de ${l.clientes?.nome ?? "cliente"}`} onClick={() => setExcluir(l)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
              </div>
            </li>
          );
        })}
        {!isPending && !(lista ?? []).length && <li className="px-5 py-8 text-center text-muted-foreground">Nenhum lembrete programado ainda.</li>}
      </ul>
      <DialogLembrete aberto={aberto} aoFechar={() => setAberto(false)} barbeariaId={barbeariaId} fuso={fuso} clientes={clientes} editando={editando} />
      <ConfirmDialog open={!!excluir} onOpenChange={(v) => !v && setExcluir(null)} titulo="Excluir lembrete?"
        descricao={`${excluir?.clientes?.nome ?? "O cliente"} deixa de receber esta mensagem. O histórico de envios continua guardado.`} onConfirm={remover} />
    </section>
  );
}
