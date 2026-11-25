import { Link } from "@tanstack/react-router";
import { CalendarClock, Check, Gift, Package, Repeat, Sparkles } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/lib/tenant";
import type { PlanoPublico } from "@/lib/publico.functions";
import type { Barbearia } from "@/lib/tipos";
import { brl } from "@/lib/tipos";

export function linkWhatsapp(numero: string, texto: string) {
  return `https://wa.me/${numero.replace(/\D/g, "")}?text=${encodeURIComponent(texto)}`;
}

function duracao(d: number) {
  if (d % 30 === 0) return d === 30 ? "por mês" : `por ${d / 30} meses`;
  return `válido por ${d} dias`;
}

export function CartaoPlano({ plano, barbearia }: { plano: PlanoPublico; barbearia: Barbearia }) {
  const Icone = plano.tipo === "assinatura" ? Repeat : Package;
  return (
    <article className="flex flex-col rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-2.5 py-1 text-xs font-medium">
          <Icone className="h-3.5 w-3.5" /> {plano.tipo === "assinatura" ? "Assinatura" : "Pacote"}
        </span>
        <span className="flex items-center gap-1 text-xs text-muted-foreground"><CalendarClock className="h-3.5 w-3.5" /> {duracao(plano.duracao_dias)}</span>
      </div>
      <h3 className="mt-3 font-display text-lg font-semibold">{plano.nome}</h3>
      {plano.descricao && <p className="mt-1 text-sm text-muted-foreground">{plano.descricao}</p>}
      <p className="mt-3 font-display text-2xl font-bold">{brl(Number(plano.preco))}</p>
      {plano.servicos.length > 0 && (
        <ul className="mt-3 flex-1 space-y-1.5 text-sm">
          {plano.servicos.map((s) => (
            <li key={s.servico_id} className="flex items-center gap-2">
              <Check className="h-4 w-4 shrink-0 text-brand" />
              {s.quantidade ? `${s.quantidade}x ` : ""}{s.nome}{!s.quantidade && plano.tipo === "assinatura" ? " ilimitado" : ""}
            </li>
          ))}
        </ul>
      )}
      <Button asChild className="mt-4 w-full rounded-full">
        <a href={linkWhatsapp(barbearia.whatsapp, `Olá! Tenho interesse no plano "${plano.nome}" (${brl(Number(plano.preco))}) da ${barbearia.nome}.`)} target="_blank" rel="noreferrer">
          Quero este plano
        </a>
      </Button>
    </article>
  );
}

export function CartaoPresentePublico({ barbearia }: { barbearia: Barbearia }) {
  const valores = barbearia.cartao_presente_valores ?? [50, 100, 150];
  return (
    <article className="rounded-2xl border border-border bg-card p-5">
      <div className="flex items-center gap-2"><Gift className="h-5 w-5 text-brand" /><h3 className="font-display text-lg font-semibold">Cartão presente</h3></div>
      <p className="mt-1 text-sm text-muted-foreground">Presenteie alguém com um atendimento em {barbearia.nome}. O saldo pode ser usado em serviços e produtos.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        {valores.map((v) => (
          <a key={v} href={linkWhatsapp(barbearia.whatsapp, `Olá! Quero comprar um cartão presente de ${brl(Number(v))} da ${barbearia.nome}.`)} target="_blank" rel="noreferrer"
            className="rounded-full border border-border px-4 py-2 text-sm font-medium transition-colors hover:border-brand hover:bg-brand-soft">
            {brl(Number(v))}
          </a>
        ))}
      </div>
    </article>
  );
}

export type FidelidadePublica = { ativa: boolean; meta: number; recompensa: string; consulta_whatsapp: boolean; numero: string | null };

/** Regra pública da fidelidade (sem saldos). */
export function useFidelidadePublica() {
  const { barbearia } = useTenant();
  return useQuery({
    queryKey: ["fidelidade_publica", barbearia.slug], enabled: !!barbearia.fidelidade_ativa, staleTime: 60_000,
    queryFn: async () => { const r = await supabase.rpc("fidelidade_publica", { _slug: barbearia.slug }); if (r.error) throw r.error; return r.data as FidelidadePublica | null; },
  }).data ?? null;
}

/** Botão que abre o WhatsApp do estabelecimento com "MEUS PONTOS": o saldo só volta para o próprio número. */
export function BotaoMeusPontos({ f }: { f: FidelidadePublica | null }) {
  if (!f?.consulta_whatsapp || !f.numero) return null;
  return <Button variant="outline" className="rounded-full" asChild><a href={linkWhatsapp(f.numero, "MEUS PONTOS")} target="_blank" rel="noopener noreferrer">Ver meus pontos no WhatsApp</a></Button>;
}

export function SeloFidelidade() {
  const f = useFidelidadePublica();
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-brand/40 bg-brand-soft p-4 text-sm sm:flex-row sm:items-center">
      <Sparkles className="hidden h-5 w-5 shrink-0 text-brand sm:block" />
      <p className="flex-1"><span className="font-medium">Programa de fidelidade:</span> ganhe 1 ponto a cada atendimento concluído{f ? `; ${f.meta} pontos valem ${f.recompensa}.` : "."}</p>
      <BotaoMeusPontos f={f} />
    </div>
  );
}

/** Faixa resumida para a página inicial. Não renderiza nada sem planos ativos. */
export function FaixaVantagens({ planos, barbearia }: { planos: PlanoPublico[]; barbearia: Barbearia }) {
  if (planos.length === 0 && !barbearia.cartao_presente_publico) return null;
  return (
    <section className="mt-10">
      <div className="mb-3 flex items-end justify-between gap-2">
        <h2 className="font-display text-lg font-semibold">Planos e vantagens</h2>
        <Link to="/b/$slug/planos" params={{ slug: barbearia.slug }} className="text-sm text-muted-foreground underline">Ver tudo</Link>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {planos.slice(0, 2).map((p) => <CartaoPlano key={p.id} plano={p} barbearia={barbearia} />)}
        {planos.length < 2 && barbearia.cartao_presente_publico && <CartaoPresentePublico barbearia={barbearia} />}
      </div>
    </section>
  );
}
