import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { BellRing, CalendarPlus, Cake, MessageCircle, Search, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/lib/tenant";
import { telefoneCanonico } from "@/lib/telefone";
import { FUSO_PADRAO, hojeISO, type Cliente } from "@/lib/tipos";
import { MESES, mensagemAniversario, proximoAniversario } from "@/lib/aniversario";
import { useAniversariantes } from "@/components/painel/aniversariantes";

type Filtro = "hoje" | "7" | "30" | "todos" | "sem" | `m${number}`;
const quando = (d: number) => (d === 0 ? "Hoje" : d === 1 ? "Amanhã" : `Em ${d} dias`);
const zap = (tel: string, txt: string) => `https://wa.me/${telefoneCanonico(tel)}?text=${encodeURIComponent(txt)}`;

export function AbaAniversariantes({ onAbrir }: { onAbrir: (c: Cliente) => void }) {
  const { barbearia, clientes, salvarBarbearia } = useTenant();
  const pedePagina = barbearia.aniversario_publico !== false;
  const [salvandoOpcao, setSalvandoOpcao] = useState(false);
  const alternarPagina = async (v: boolean) => {
    setSalvandoOpcao(true);
    try { await salvarBarbearia({ aniversario_publico: v }); toast.success(v ? "A página vai pedir o aniversário (só uma vez por cliente)" : "A página não pede mais o aniversário"); }
    catch { toast.error("Não foi possível salvar."); } finally { setSalvandoOpcao(false); }
  };
  const hoje = hojeISO(barbearia.fuso ?? FUSO_PADRAO);
  const [filtro, setFiltro] = useState<Filtro>("30");
  const [busca, setBusca] = useState("");
  const { data: mes } = useAniversariantes("mes");
  const extra = useMemo(() => new Map((mes?.lista ?? []).map((a) => [a.cliente_id, a])), [mes]);
  const { data: auto } = useQuery({
    queryKey: ["automacoes", barbearia.id, "aniversario"],
    queryFn: async () => (await supabase.from("automacoes").select("ativo").eq("barbearia_id", barbearia.id).eq("tipo", "aniversario").maybeSingle()).data,
  });

  const lista = useMemo(() => clientes.map((c) => ({ c, p: proximoAniversario(c.aniversario, hoje) })), [clientes, hoje]);
  const com = lista.filter((x) => x.p).sort((a, b) => a.p!.dias - b.p!.dias);
  const sem = lista.filter((x) => !x.p);
  const conta = (n: number) => com.filter((x) => x.p!.dias <= n).length;
  const porMes = MESES.map((_, i) => com.filter((x) => x.p!.mes === i + 1).length);

  const q = busca.trim().toLowerCase();
  const visiveis = (filtro === "sem" ? sem : com.filter((x) => {
    const d = x.p!.dias;
    if (filtro === "hoje") return d === 0;
    if (filtro === "7") return d <= 7;
    if (filtro === "30") return d <= 30;
    if (filtro.startsWith("m")) return x.p!.mes === Number(filtro.slice(1));
    return true;
  })).filter((x) => !q || x.c.nome.toLowerCase().includes(q));

  const pedirData = `Oi! Aqui é da ${barbearia.nome}. Queremos te mandar um mimo no seu aniversário 🎉 Responda com ANIVERSÁRIO e a data, ex.: ANIVERSÁRIO 15/03.`;
  const chips: [Filtro, string, number][] = [["hoje", "Hoje", conta(0)], ["7", "7 dias", conta(7)], ["30", "30 dias", conta(30)], ["todos", "Todos", com.length], ["sem", "Sem data", sem.length]];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {([["Hoje", conta(0)], ["Próximos 7 dias", conta(7)], ["Próximos 30 dias", conta(30)], ["Sem data informada", sem.length]] as const).map(([t, n]) => (
          <div key={t} className="rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-soft)]">
            <p className="text-xs text-muted-foreground">{t}</p><p className="mt-1 font-display text-2xl font-bold">{n}</p>
          </div>
        ))}
      </div>

      <div className={`flex flex-col gap-3 rounded-2xl border p-4 text-sm sm:flex-row sm:items-center ${auto?.ativo ? "border-border bg-card" : "border-brand bg-brand-soft"}`}>
        <BellRing className="h-5 w-5 shrink-0 text-brand" />
        <p className="flex-1">{auto?.ativo ? "Mensagem automática de aniversário ligada: o cliente recebe parabéns pelo WhatsApp no dia." : "Mensagem automática de aniversário desligada. Ligue para parabenizar sem esforço."} O sino avisa os aniversários de hoje e dos próximos 3 dias.</p>
        <Button asChild size="sm" variant="outline" className="rounded-full"><Link to="/painel/clientes" search={{ aba: "automacoes" }}>Configurar</Link></Button>
      </div>

      <label className="flex items-start gap-3 rounded-2xl border border-border bg-card p-4 text-sm">
        <Switch checked={pedePagina} disabled={salvandoOpcao} onCheckedChange={alternarPagina} aria-label="Pedir aniversário na página de agendamento" />
        <span><span className="block font-medium">Pedir aniversário na página de agendamento</span>
          <span className="text-xs text-muted-foreground">{pedePagina ? "Perguntado só uma vez, depois do primeiro agendamento, e só para quem ainda não informou." : "Desligado: a página não pergunta. Você ainda pode cadastrar na ficha do cliente ou o cliente pode enviar pelo WhatsApp."}</span></span>
      </label>

      <div className="rounded-2xl border border-border bg-card p-4">
        <p className="mb-3 text-sm font-medium">Aniversários por mês</p>
        <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-12">
          {MESES.map((m, i) => {
            const ativo = filtro === `m${i + 1}`;
            return (
              <button key={m} onClick={() => setFiltro(ativo ? "30" : `m${i + 1}`)} aria-pressed={ativo}
                className={`rounded-xl border px-1 py-2 text-center text-xs transition-colors ${ativo ? "border-brand bg-brand-soft" : "border-border hover:bg-muted"}`}>
                <span className="block capitalize text-muted-foreground">{m.slice(0, 3)}</span>
                <span className="block font-display text-base font-semibold">{porMes[i]}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {chips.map(([k, t, n]) => (
            <button key={k} onClick={() => setFiltro(k)} aria-pressed={filtro === k}
              className={`rounded-full border px-3 py-1.5 text-xs ${filtro === k ? "border-foreground bg-foreground text-background" : "border-border bg-card"}`}>{t} · {n}</button>
          ))}
        </div>
        <div className="relative sm:w-64"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar cliente" className="pl-9" aria-label="Buscar cliente" /></div>
      </div>

      {!visiveis.length ? (
        <div className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          <Cake className="mx-auto mb-2 h-6 w-6" />{filtro === "sem" ? "Todos os clientes já informaram o aniversário." : "Nenhum aniversário neste período."}
        </div>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {visiveis.map(({ c, p }) => {
            const e = extra.get(c.id);
            return (
              <li key={c.id} className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-center ${p?.dias === 0 ? "bg-brand-soft" : ""}`}>
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl bg-muted text-center leading-none">
                    {p ? <><span className="font-display text-base font-bold">{String(p.dia).padStart(2, "0")}</span><span className="text-[10px] uppercase text-muted-foreground">{MESES[p.mes - 1]!.slice(0, 3)}</span></> : <Cake className="h-4 w-4 text-muted-foreground" />}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-medium">{c.nome}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {p ? quando(p.dias) : "Sem data"}{e?.profissional ? ` · ${e.profissional}` : ""}{e?.pontos != null ? ` · ${e.pontos} pts` : ""}{c.optout ? " · não recebe mensagens" : ""}
                    </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  {c.whatsapp && !c.optout && (
                    <Button asChild size="sm" className="flex-1 rounded-full sm:flex-none">
                      <a href={zap(c.whatsapp, p ? mensagemAniversario(c.nome, barbearia.nome, e?.pontos) : pedirData)} target="_blank" rel="noopener noreferrer">
                        <MessageCircle className="mr-1 h-4 w-4" />{p ? "Parabenizar" : "Pedir data"}
                      </a>
                    </Button>
                  )}
                  <Button size="sm" variant="outline" className="rounded-full" onClick={() => onAbrir(c)} aria-label={`Abrir ficha de ${c.nome}`}><UserRound className="h-4 w-4 sm:mr-1" /><span className="hidden sm:inline">Ficha</span></Button>
                  <Button asChild size="sm" variant="outline" className="rounded-full" aria-label={`Agendar ${c.nome}`}><Link to="/painel/agenda"><CalendarPlus className="h-4 w-4 sm:mr-1" /><span className="hidden sm:inline">Agendar</span></Link></Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
