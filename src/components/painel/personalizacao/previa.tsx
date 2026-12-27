import { CalendarDays, Clock, MapPin, Phone, ShoppingBag, Sparkles, Star, UserRound } from "lucide-react";
import { LogoBarbearia } from "@/components/logo-barbearia";
import { IconesRedes } from "@/components/redes-sociais";
import { termos } from "@/lib/segmentos";
import { formatarTelefone } from "@/lib/telefone";
import type { RedesSociais } from "@/lib/redes";
import { brl, type Barbeiro, type Servico } from "@/lib/tipos";

type Form = { nome: string; logo: string; banner: string; endereco: string; whatsapp: string; cor_destaque: string; segmento: Parameters<typeof termos>[0] };

/** Prévia ao vivo: espelha a página pública (`b.$slug.tsx`) com o que ainda não foi salvo. */
export function PreviaPagina({ form, redesOk, barbeiros, servicos }: { form: Form; redesOk: RedesSociais; barbeiros: Barbeiro[]; servicos: Servico[] }) {
  return (
    <div role="img" aria-label="Prévia da página pública" style={{ ["--brand" as string]: form.cor_destaque }} className="mx-auto max-w-[340px] overflow-hidden rounded-[2.25rem] border-[7px] border-foreground bg-canvas">
      <div className="relative h-28">
        {form.banner ? <img src={form.banner} alt="" className="h-full w-full object-cover" /> : <div className="h-full w-full bg-brand" />}
        <div className="absolute inset-0 bg-gradient-to-t from-foreground/40 to-transparent" />
      </div>
      <div className="relative -mt-7 space-y-4 px-3 pb-4">
        <div className="flex items-start gap-3 rounded-2xl border border-border bg-card p-3.5 shadow-[var(--shadow-soft)]">
          <LogoBarbearia logo={form.logo} nome={form.nome} className="h-12 w-12 rounded-xl" />
          <div className="min-w-0 text-xs text-muted-foreground">
            <p className="font-display text-base font-bold leading-tight text-foreground">{form.nome || "Nome do estabelecimento"}</p>
            {form.endereco && <p className="mt-1 flex gap-1"><MapPin className="mt-0.5 h-3 w-3 shrink-0" />{form.endereco}</p>}
            {form.whatsapp && <p className="mt-0.5 flex items-center gap-1"><Phone className="h-3 w-3 shrink-0" />{formatarTelefone(form.whatsapp)}</p>}
            <div inert><IconesRedes redes={redesOk} className="mt-2" /></div>
          </div>
        </div>
        <div>
          <Passo n={1} texto={`Escolha o ${termos(form.segmento).profissional}`} />
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-brand bg-brand-soft p-3 ring-1 ring-brand">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-card"><Sparkles className="h-4 w-4" /></span>
              <p className="mt-1.5 text-xs font-medium">Qualquer disponível</p>
            </div>
            {barbeiros.slice(0, 1).map((b) => (
              <div key={b.id} className="min-w-0 rounded-xl border border-border bg-card p-3">
                {b.foto ? <img src={b.foto} alt="" className="h-9 w-9 rounded-full object-cover" /> : <span className="grid h-9 w-9 place-items-center rounded-full bg-muted text-xs font-semibold">{b.nome.slice(0, 1)}</span>}
                <p className="mt-1.5 truncate text-xs font-medium">{b.nome}</p>
                <p className="flex items-center gap-1 text-[11px] text-muted-foreground"><Star className="h-3 w-3 fill-brand text-brand" /> {Number(b.avaliacao).toFixed(1).replace(".", ",")}</p>
              </div>
            ))}
          </div>
        </div>
        <div>
          <Passo n={2} texto="Escolha o serviço" />
          <div className="space-y-2">
            {servicos.slice(0, 2).map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card p-3 text-xs">
                <div className="min-w-0"><p className="truncate font-medium">{s.nome}</p><p className="flex items-center gap-1 text-muted-foreground"><Clock className="h-3 w-3" /> {s.duracao} min</p></div>
                <span className="shrink-0 font-display font-semibold">{brl(s.preco)}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-full bg-brand py-2.5 text-center text-sm font-semibold text-brand-foreground">Confirmar agendamento</div>
      </div>
      <div className="grid grid-cols-3 gap-1 border-t border-border bg-card px-2 pb-3 pt-1.5 text-[10px] text-muted-foreground">
        {([["Agendar", CalendarDays], ["Loja", ShoppingBag], ["Perfil", UserRound]] as const).map(([t, I], i) => (
          <span key={t} className={`flex flex-col items-center gap-0.5 rounded-lg py-1 ${i === 0 ? "bg-brand text-brand-foreground" : ""}`}><I className="h-4 w-4" />{t}</span>
        ))}
      </div>
    </div>
  );
}

function Passo({ n, texto }: { n: number; texto: string }) {
  return (
    <p className="mb-2 flex items-center gap-1.5 font-display text-sm font-semibold">
      <span className="grid h-5 w-5 place-items-center rounded-full bg-brand text-[11px] text-brand-foreground">{n}</span> {texto}
    </p>
  );
}
