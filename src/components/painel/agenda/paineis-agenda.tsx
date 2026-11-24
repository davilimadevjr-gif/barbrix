import { useMemo, useState } from "react";
import { ArrowLeft, Plus, Search, UserRound, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { formatarTelefone } from "@/lib/telefone";
import { localParaISO, somarDias, type Cliente } from "@/lib/tipos";
import { useTenant } from "@/lib/tenant";
import { hhmm, minutos } from "./agenda-visual";

const sel = "h-12 w-full rounded-md border border-input bg-background px-3 text-sm";

function Rotulo({ t, children }: { t: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-muted-foreground">{t}</span>
      {children}
    </label>
  );
}

export function PainelLateral({ titulo, onFechar, rodape, children }: { titulo: string; onFechar: () => void; rodape: React.ReactNode; children: React.ReactNode }) {
  return (
    <Sheet open onOpenChange={(v) => !v && onFechar()}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-md [&>button]:hidden">
        <div className="flex items-center gap-3 border-b border-border px-5 py-4">
          <button type="button" aria-label="Fechar" onClick={onFechar} className="rounded-full p-1 hover:bg-muted"><X className="h-5 w-5" /></button>
          <SheetTitle className="font-display text-xl font-bold">{titulo}</SheetTitle>
        </div>
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">{children}</div>
        <div className="grid grid-cols-2 gap-3 border-t border-border px-5 py-4">{rodape}</div>
      </SheetContent>
    </Sheet>
  );
}

function opcoesHora(passo: number) {
  const l: string[] = [];
  for (let m = 0; m < 24 * 60; m += Math.min(passo, 15)) l.push(hhmm(m));
  return l;
}

/** Bloqueio de horário de um barbeiro (usa folgas com início/fim; a agenda deixa de oferecer o intervalo). */
export function PainelBloqueio({ dia: diaIni, hora, barbeiro: barbIni, passo, onFechar, onSalvo }: { dia: string; hora: string; barbeiro: string | null; passo: number; onFechar: () => void; onSalvo: () => void }) {
  const { barbearia, barbeiros, salvarFolga } = useTenant();
  const [dia, setDia] = useState(diaIni);
  const [ini, setIni] = useState(hora || "09:00");
  const [fim, setFim] = useState(hhmm(Math.min(minutos(hora || "09:00") + passo, 24 * 60 - 1)));
  const [barb, setBarb] = useState(barbIni ?? barbeiros[0]?.id ?? "");
  const [motivo, setMotivo] = useState("");
  const [salvando, setSalvando] = useState(false);
  const horas = useMemo(() => opcoesHora(passo), [passo]);
  const salvar = async () => {
    if (!barb) return void toast.error("Escolha o funcionário");
    if (minutos(fim) <= minutos(ini)) return void toast.error("O fim precisa ser depois do início");
    setSalvando(true);
    try {
      await salvarFolga({ barbeiro_id: barb, inicio: localParaISO(`${dia}T${ini}`, barbearia.fuso), fim: localParaISO(`${dia}T${fim}`, barbearia.fuso), motivo: motivo.trim().slice(0, 120) || "Bloqueio de horário" });
      onSalvo(); onFechar(); toast.success("Horário bloqueado");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível bloquear");
    } finally { setSalvando(false); }
  };
  return (
    <PainelLateral titulo="Novo bloqueio de horário" onFechar={onFechar} rodape={<>
      <Button variant="outline" className="h-12 uppercase" onClick={onFechar}>Cancelar</Button>
      <Button className="h-12 uppercase" disabled={salvando} onClick={salvar}>Salvar</Button>
    </>}>
      <Rotulo t="Data"><Input type="date" className="h-12" value={dia} onChange={(e) => setDia(e.target.value || diaIni)} /></Rotulo>
      <div className="grid grid-cols-2 gap-3">
        <Rotulo t="Início"><select className={sel} value={ini} onChange={(e) => setIni(e.target.value)}>{horas.map((h) => <option key={h}>{h}</option>)}</select></Rotulo>
        <Rotulo t="Fim"><select className={sel} value={fim} onChange={(e) => setFim(e.target.value)}>{horas.map((h) => <option key={h}>{h}</option>)}</select></Rotulo>
      </div>
      <Rotulo t="Funcionário"><select className={sel} value={barb} onChange={(e) => setBarb(e.target.value)}>{barbeiros.map((b) => <option key={b.id} value={b.id}>{b.nome}</option>)}</select></Rotulo>
      <Rotulo t="Motivo"><Textarea rows={4} maxLength={120} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Almoço, reunião, compromisso…" /></Rotulo>
    </PainelLateral>
  );
}

export const RAZOES_FOLGA = ["Dia pessoal", "Doença", "Férias", "Treinamento", "Não compareceu", "Outro"];

/** Folga de um barbeiro: dia inteiro (1 ou mais dias) ou um período; pode repetir semanalmente. */
export function PainelFolga({ dia: diaIni, barbeiro: barbIni, onFechar, onSalvo }: { dia: string; barbeiro: string | null; onFechar: () => void; onSalvo: () => void }) {
  const { barbearia, barbeiros, salvarFolga } = useTenant();
  const [barb, setBarb] = useState(barbIni ?? barbeiros[0]?.id ?? "");
  const [todoDia, setTodoDia] = useState(true);
  const [dia, setDia] = useState(diaIni);
  const [dias, setDias] = useState(1);
  const [ini, setIni] = useState("09:00");
  const [fim, setFim] = useState("12:00");
  const [repetir, setRepetir] = useState(false);
  const [semanas, setSemanas] = useState(4);
  const [razao, setRazao] = useState("");
  const [salvando, setSalvando] = useState(false);
  const horas = useMemo(() => opcoesHora(30), []);
  const nome = barbeiros.find((b) => b.id === barb)?.nome;
  const salvar = async () => {
    if (!barb) return void toast.error("Escolha o funcionário");
    if (!razao) return void toast.error("Escolha a razão da folga");
    if (!todoDia && minutos(fim) <= minutos(ini)) return void toast.error("O fim precisa ser depois do início");
    setSalvando(true);
    try {
      const n = repetir ? Math.min(Math.max(semanas, 1), 26) : 1;
      for (let i = 0; i < n; i++) {
        const d = somarDias(dia, i * 7);
        const de = todoDia ? `${d}T00:00` : `${d}T${ini}`;
        const ate = todoDia ? `${somarDias(d, Math.min(Math.max(dias, 1), 60))}T00:00` : `${d}T${fim}`;
        await salvarFolga({ barbeiro_id: barb, inicio: localParaISO(de, barbearia.fuso), fim: localParaISO(ate, barbearia.fuso), motivo: razao });
      }
      onSalvo(); onFechar(); toast.success(n > 1 ? `${n} folgas adicionadas` : "Folga adicionada");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar a folga");
    } finally { setSalvando(false); }
  };
  return (
    <PainelLateral titulo={`Adicionar folga${nome ? ` • ${nome}` : ""}`} onFechar={onFechar} rodape={<>
      <Button variant="outline" className="h-12 uppercase" onClick={onFechar}>Cancelar</Button>
      <Button className="h-12 uppercase" disabled={salvando} onClick={salvar}>Salvar</Button>
    </>}>
      <Rotulo t="Funcionário"><select className={sel} value={barb} onChange={(e) => setBarb(e.target.value)}>{barbeiros.map((b) => <option key={b.id} value={b.id}>{b.nome}</option>)}</select></Rotulo>
      <div className="flex items-center gap-4">
        <label className="flex items-center gap-2 text-sm font-medium"><Checkbox checked={todoDia} onCheckedChange={(v) => setTodoDia(v === true)} /> Todo o dia</label>
        {todoDia && (
          <label className="flex items-center gap-2 border-l border-border pl-4 text-sm text-muted-foreground">
            <Input type="number" min={1} max={60} value={dias} onChange={(e) => setDias(Number(e.target.value) || 1)} className="h-9 w-16" /> dia(s)
          </label>
        )}
      </div>
      <div>
        <p className="mb-2 text-sm font-semibold">Selecione a data</p>
        <div className="flex flex-wrap items-end gap-4">
          <Rotulo t="Data"><Input type="date" className="h-12" value={dia} onChange={(e) => setDia(e.target.value || diaIni)} /></Rotulo>
          <label className="flex h-12 items-center gap-2 text-sm"><Checkbox checked={repetir} onCheckedChange={(v) => setRepetir(v === true)} /> Repetir toda semana</label>
          {repetir && (
            <label className="flex h-12 items-center gap-2 text-sm text-muted-foreground">por <Input type="number" min={1} max={26} value={semanas} onChange={(e) => setSemanas(Number(e.target.value) || 1)} className="h-9 w-16" /> semanas</label>
          )}
        </div>
      </div>
      {!todoDia && (
        <div className="grid grid-cols-2 gap-3">
          <Rotulo t="Início"><select className={sel} value={ini} onChange={(e) => setIni(e.target.value)}>{horas.map((h) => <option key={h}>{h}</option>)}</select></Rotulo>
          <Rotulo t="Fim"><select className={sel} value={fim} onChange={(e) => setFim(e.target.value)}>{horas.map((h) => <option key={h}>{h}</option>)}</select></Rotulo>
        </div>
      )}
      <div>
        <p className="mb-2 text-sm font-semibold">Agendar tempo livre</p>
        <div className="overflow-hidden rounded-xl border border-border">
          {RAZOES_FOLGA.map((r) => (
            <button key={r} type="button" onClick={() => setRazao(r)}
              className={`block w-full border-b border-border px-4 py-3 text-left text-sm last:border-0 ${razao === r ? "bg-muted font-semibold" : "hover:bg-muted/60"}`}>
              {r}
            </button>
          ))}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">Durante a folga, os clientes não conseguem agendar com este funcionário.</p>
    </PainelLateral>
  );
}

/** Busca de clientes (nome ou telefone) com opção de novo cliente. */
export function BuscaCliente({ onVoltar, onEscolher, onNovo }: { onVoltar: () => void; onEscolher: (c: Cliente) => void; onNovo: (termo: string) => void }) {
  const { clientes } = useTenant();
  const [q, setQ] = useState("");
  const t = q.trim().toLowerCase(), dig = q.replace(/\D/g, "");
  const lista = clientes
    .filter((c) => !t || c.nome.toLowerCase().includes(t) || (dig.length >= 3 && c.whatsapp.includes(dig)))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
    .slice(0, 60);
  let letra = "";
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <button type="button" aria-label="Voltar" onClick={onVoltar} className="rounded-full p-1 hover:bg-muted"><ArrowLeft className="h-5 w-5" /></button>
        <p className="font-display text-lg font-semibold">Busca de clientes</p>
      </div>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Digite o nome ou telefone…" className="h-12 pl-9" />
      </div>
      <button type="button" onClick={() => onNovo(q)} className="flex w-full items-center gap-3 border-b border-border py-3 text-sm hover:text-foreground">
        <Plus className="h-5 w-5" /> Adicionar novo cliente{q.trim() ? `: “${q.trim()}”` : ""}
      </button>
      <ul>
        {lista.map((c) => {
          const l = (c.nome[0] ?? "#").toUpperCase();
          const cab = l !== letra ? (letra = l) : null;
          return (
            <li key={c.id}>
              {cab && <p className="mt-2 text-xs font-semibold text-muted-foreground">{cab}</p>}
              <button type="button" onClick={() => onEscolher(c)} className="flex w-full items-center gap-3 border-b border-border py-2.5 text-left hover:bg-muted/50">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-muted text-sm text-muted-foreground">{l}</span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{c.nome}</span>
                  <span className="block text-xs text-muted-foreground">{c.whatsapp ? formatarTelefone(c.whatsapp) : "Sem telefone"}</span>
                </span>
              </button>
            </li>
          );
        })}
        {lista.length === 0 && <li className="py-6 text-center text-sm text-muted-foreground">Nenhum cliente encontrado.</li>}
      </ul>
    </div>
  );
}

export function CartaoCliente({ nome, zap, onAbrir, onLimpar }: { nome: string; zap: string; onAbrir: () => void; onLimpar: () => void }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-dashed border-border p-4">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-border"><UserRound className="h-6 w-6 text-muted-foreground" /></span>
      <button type="button" onClick={onAbrir} className="min-w-0 flex-1 text-left">
        {nome ? (
          <>
            <span className="block truncate font-semibold">{nome}</span>
            <span className="block text-xs text-muted-foreground">{zap ? formatarTelefone(zap) : "Sem telefone"}</span>
          </>
        ) : (
          <span className="text-sm text-muted-foreground">Selecione um cliente ou deixe em branco para chegada</span>
        )}
      </button>
      {nome ? (
        <button type="button" aria-label="Remover cliente" onClick={onLimpar} className="rounded-full p-1 hover:bg-muted"><X className="h-5 w-5" /></button>
      ) : (
        <button type="button" aria-label="Buscar cliente" onClick={onAbrir} className="rounded-full p-1 hover:bg-muted"><Plus className="h-6 w-6" /></button>
      )}
    </div>
  );
}
