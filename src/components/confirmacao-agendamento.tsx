import { Link } from "@tanstack/react-router";
import { CalendarPlus, Cake, CheckCircle2, Copy, ExternalLink, MessageCircle, RotateCcw, Store } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CampoAniversario } from "@/components/campo-aniversario";
import { aniversarioValido } from "@/lib/aniversario";
import { brl, dataBR, DIAS_SEMANA, diaDaSemana, hojeISO } from "@/lib/tipos";

type Aniv = { dia: number; mes: number } | null;
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

function contagem(dia: string, hoje: string) {
  const d = Math.round((Date.parse(dia) - Date.parse(hoje)) / 86400000);
  return d <= 0 ? "Hoje" : d === 1 ? "Amanhã" : `Em ${d} dias`;
}

function somaMin(dia: string, hora: string, min: number) {
  const [h, m] = hora.split(":").map(Number);
  const d = new Date(`${dia}T00:00:00Z`);
  d.setUTCMinutes((h ?? 0) * 60 + (m ?? 0) + min);
  return d.toISOString().slice(0, 16).replace(/[-:]/g, "") + "00";
}

export function ConfirmacaoAgendamento(p: {
  nome: string; dia: string; hora: string; total: number; link: string; prazo: string; mensagem: string;
  zapCliente: string; fuso: string; slug: string; nomeLoja: string; zapLoja?: string | null;
  endereco?: string | null; placeId?: string | null; servico?: { nome: string; duracao: number } | null;
  profissionalRotulo: string; profissional?: { nome: string; foto?: string | null } | null; produto?: string | null;
  temLoja: boolean; mostrarAniv: boolean; anivPos: Aniv; setAnivPos: (a: Aniv) => void; anivSalvo: boolean;
  salvarAniv: () => void; pularAniv: () => void; novo: () => void;
}) {
  const [, mes, d] = p.dia.split("-");
  const semana = DIAS_SEMANA[diaDaSemana(p.dia)];
  const dur = p.servico?.duracao ?? 30;
  const ini = somaMin(p.dia, p.hora, 0), fim = somaMin(p.dia, p.hora, dur);
  const titulo = `${p.servico?.nome ?? "Atendimento"} — ${p.nomeLoja}`;
  const detalhes = `Para cancelar ou remarcar: ${p.link}`;
  const google = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(titulo)}&dates=${ini}/${fim}&ctz=${encodeURIComponent(p.fuso)}&details=${encodeURIComponent(detalhes)}${p.endereco ? `&location=${encodeURIComponent(p.endereco)}` : ""}`;
  const telLoja = (p.zapLoja ?? "").replace(/\D/g, "");
  const zapLoja = telLoja.length >= 10 ? (telLoja.length <= 11 ? `55${telLoja}` : telLoja) : "";

  const baixarIcs = () => {
    const parte = new Intl.DateTimeFormat("en-US", { timeZone: p.fuso, timeZoneName: "longOffset" }).formatToParts(new Date(`${p.dia}T12:00:00Z`)).find((x) => x.type === "timeZoneName")?.value ?? "GMT-03:00";
    const off = (parte.replace("GMT", "") || "+00:00").replace(":", "");
    const esc = (s: string) => s.replace(/[,;\\]/g, (c) => `\\${c}`).replace(/\n/g, "\\n");
    const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Marrqa//PT-BR", "BEGIN:VTIMEZONE", `TZID:${p.fuso}`, "BEGIN:STANDARD", "DTSTART:19700101T000000", `TZOFFSETFROM:${off}`, `TZOFFSETTO:${off}`, "END:STANDARD", "END:VTIMEZONE", "BEGIN:VEVENT", `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`,
      `UID:${ini}-${p.slug}@operah`, `DTSTART;TZID=${p.fuso}:${ini}`, `DTEND;TZID=${p.fuso}:${fim}`,
      `SUMMARY:${esc(titulo)}`, `DESCRIPTION:${esc(detalhes)}`, ...(p.endereco ? [`LOCATION:${esc(p.endereco)}`] : []),
      "BEGIN:VALARM", "TRIGGER:-PT1H", "ACTION:DISPLAY", "DESCRIPTION:Lembrete", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
    const a = document.createElement("a"); a.href = url; a.download = "meu-horario.ics"; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="rounded-3xl border border-border bg-card p-6 text-center shadow-[var(--shadow-soft)] sm:p-8">
        <span className="mx-auto flex h-14 w-14 animate-in zoom-in-50 items-center justify-center rounded-2xl bg-brand-soft duration-500">
          <CheckCircle2 className="h-7 w-7 text-brand" />
        </span>
        <h2 className="mt-4 font-display text-2xl font-bold sm:text-3xl">Horário reservado!</h2>
        <p className="mt-1 text-sm text-muted-foreground">{p.nome}, está tudo certo. Te esperamos!</p>

        <div className="mt-6 flex items-stretch overflow-hidden rounded-2xl border border-border text-left">
          <div className="flex w-24 shrink-0 flex-col items-center justify-center bg-brand-soft px-3 py-4 sm:w-28">
            <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{MESES[Number(mes) - 1]}</span>
            <span className="font-display text-4xl font-bold leading-none">{d}</span>
            <span className="mt-1 text-xs text-muted-foreground">{semana}</span>
          </div>
          <div className="flex min-w-0 flex-1 flex-col justify-center gap-1 border-l border-dashed border-border p-4">
            <span className="w-fit rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium">{contagem(p.dia, hojeISO(p.fuso))}</span>
            <span className="font-display text-2xl font-bold">{p.hora}</span>
            <span className="truncate text-sm text-muted-foreground">{p.servico?.nome ?? "Atendimento"} · {dur} min</span>
          </div>
        </div>

        <div className="mt-4 space-y-3 rounded-2xl bg-muted p-4 text-left text-sm">
          <div className="flex items-center gap-3">
            {p.profissional?.foto ? <img src={p.profissional.foto} alt="" className="h-10 w-10 rounded-full object-cover" />
              : <span className="flex h-10 w-10 items-center justify-center rounded-full bg-card font-semibold">{(p.profissional?.nome ?? "?")[0]}</span>}
            <div className="min-w-0"><p className="text-xs text-muted-foreground">{p.profissionalRotulo}</p><p className="truncate font-medium">{p.profissional?.nome ?? "A definir"}</p></div>
          </div>
          {p.produto && <div className="flex justify-between gap-3"><span className="text-muted-foreground">Produto</span><span className="text-right font-medium">{p.produto}</span></div>}
          <div className="flex items-center justify-between border-t border-border pt-3"><span className="text-muted-foreground">Total</span><span className="font-display text-lg font-bold">{brl(p.total)}</span></div>
          <p className="text-xs text-muted-foreground">Data: {semana}, {dataBR(p.dia)}</p>
        </div>

        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <Button asChild className="min-h-11 rounded-full"><a href={google} target="_blank" rel="noreferrer"><CalendarPlus className="mr-1.5 h-4 w-4" /> Google Agenda</a></Button>
          <Button variant="outline" className="min-h-11 rounded-full" onClick={baixarIcs}><CalendarPlus className="mr-1.5 h-4 w-4" /> iPhone / Outlook</Button>
          {zapLoja && <Button asChild variant="outline" className="min-h-11 rounded-full sm:col-span-2"><a href={`https://wa.me/${zapLoja}`} target="_blank" rel="noreferrer"><MessageCircle className="mr-1.5 h-4 w-4" /> Falar com {p.nomeLoja}</a></Button>}
        </div>
      </div>

      <div className="rounded-3xl border border-brand bg-brand-soft p-5 text-left text-sm">
        <p className="flex items-center gap-2 font-medium"><RotateCcw className="h-4 w-4" /> Precisa cancelar ou remarcar?</p>
        <p className="mt-1 text-muted-foreground">Pode fazer até {p.prazo} antes do horário. Guarde seu link.</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          <Button asChild className="min-h-11 rounded-full"><a href={p.link}><ExternalLink className="mr-1.5 h-4 w-4" /> Gerenciar</a></Button>
          <Button variant="outline" className="min-h-11 rounded-full bg-card" onClick={async () => { await navigator.clipboard.writeText(p.link).catch(() => {}); toast.success("Link copiado"); }}><Copy className="mr-1.5 h-4 w-4" /> Copiar link</Button>
          <Button asChild variant="outline" className="min-h-11 rounded-full bg-card"><a href={`https://wa.me/${p.zapCliente}?text=${encodeURIComponent(p.mensagem)}`} target="_blank" rel="noreferrer"><MessageCircle className="mr-1.5 h-4 w-4" /> Meu WhatsApp</a></Button>
        </div>
      </div>

      {p.mostrarAniv && (
        <div className="rounded-3xl border border-border bg-card p-5 text-left text-sm">
          <p className="flex items-center gap-2 font-medium"><Cake className="h-4 w-4 text-brand" /> Ganhe um mimo no seu aniversário <span className="text-xs font-normal text-muted-foreground">(opcional)</span></p>
          {p.anivSalvo ? <p className="mt-2 text-muted-foreground">Anotado! Vamos lembrar de você no seu dia. Não vamos perguntar de novo.</p> : (
            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
              <div className="flex-1"><CampoAniversario id="aniv-pos" valor={p.anivPos} onChange={p.setAnivPos} /></div>
              <Button className="min-h-11 rounded-full" disabled={!p.anivPos || !aniversarioValido(p.anivPos.dia, p.anivPos.mes)} onClick={p.salvarAniv}>Salvar</Button>
              <Button variant="ghost" className="min-h-11 rounded-full" onClick={p.pularAniv}>Agora não</Button>
            </div>
          )}
        </div>
      )}

      <div className="grid gap-2 sm:grid-cols-2">
        <Button variant="outline" className="min-h-11 rounded-full" onClick={p.novo}>Novo agendamento</Button>
        {p.temLoja && <Button asChild variant="ghost" className="min-h-11 rounded-full"><Link to="/b/$slug/loja" params={{ slug: p.slug }}><Store className="mr-1.5 h-4 w-4" /> Ver a loja</Link></Button>}
      </div>
    </div>
  );
}
