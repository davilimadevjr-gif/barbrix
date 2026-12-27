import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { FUNCOES_PLANO, PERIODOS, isPeriodo, type Periodo } from "@/lib/periodos";
import { PlanosPeriodos } from "@/components/planos-periodos";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, Check, ChevronDown, CreditCard, Download, ExternalLink, HelpCircle, MessageCircle, ShieldCheck, Users } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { toast } from "sonner";
import { EmbeddedCheckout, EmbeddedCheckoutProvider } from "@stripe/react-stripe-js";
import { PageHeader } from "@/components/painel/page-header";
import { ConfirmDialog } from "@/components/painel/form-dialog";
import { PaymentTestModeBanner } from "@/components/PaymentTestModeBanner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { brl } from "@/lib/tipos";
import { useTenant } from "@/lib/tenant";
import { getStripe } from "@/lib/stripe";
import { dataBR, WHATSAPP_COMERCIAL, type Situacao } from "@/lib/assinatura";
import { abrirPortal, alterarAssinatura, iniciarCheckout, obterAssinatura } from "@/lib/assinatura.functions";

export const Route = createFileRoute("/painel/assinatura")({
  validateSearch: (s: Record<string, unknown>): { session_id?: string | undefined } => ({
    session_id: typeof s["session_id"] === "string" ? s["session_id"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Assinatura — Marrqá" },
      { name: "description", content: "Plano atual, próxima cobrança, faturas e gestão da assinatura do estabelecimento." },
      { property: "og:title", content: "Assinatura — Marrqá" },
      { property: "og:description", content: "Plano atual, faturas e gestão da assinatura." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Assinatura,
});

const statusTexto: Record<string, string> = {
  trialing: "Em teste grátis",
  active: "Ativa",
  past_due: "Pagamento pendente",
  canceled: "Cancelada",
  unpaid: "Não paga",
  incomplete: "Aguardando pagamento",
  incomplete_expired: "Expirada",
  paused: "Pausada",
};
const faturaTexto: Record<string, string> = { paid: "Paga", open: "Em aberto", void: "Anulada", uncollectible: "Não cobrável", draft: "Rascunho" };

function Assinatura() {
  const { barbearia } = useTenant();
  const { session_id } = Route.useSearch();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const obter = useServerFn(obterAssinatura);
  const checkout = useServerFn(iniciarCheckout);
  const portal = useServerFn(abrirPortal);
  const alterar = useServerFn(alterarAssinatura);
  const [checkoutPlano, setCheckoutPlano] = useState<Periodo | null>(null);
  const [cancelar, setCancelar] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  const q = useQuery({
    queryKey: ["assinatura", barbearia.id, session_id ?? ""],
    queryFn: async () => {
      const r = await obter({ data: { sessionId: session_id } });
      if ("error" in r) throw new Error(r.error);
      if (session_id) {
        qc.invalidateQueries({ queryKey: ["situacao-assinatura", barbearia.id] });
        navigate({ to: "/painel/assinatura", search: {}, replace: true });
      }
      return r;
    },
  });

  const s: Situacao | null = q.data?.situacao ?? null;
  const a = s?.assinatura ?? null;
  const temStripe = !!a?.stripe_subscription_id && a.environment === q.data?.ambiente;
  const ativa = temStripe && ["active", "trialing", "past_due"].includes(a!.status);
  const periodoAtual: Periodo | null = ativa ? (q.data?.periodo ?? "mensal") : null;
  const infoPlano = periodoAtual ? PERIODOS[periodoAtual] : null;

  const atualizar = async () => {
    await qc.invalidateQueries({ queryKey: ["assinatura", barbearia.id] });
    await qc.invalidateQueries({ queryKey: ["situacao-assinatura", barbearia.id] });
    await qc.invalidateQueries({ queryKey: ["minha-barbearia"] });
  };

  const executar = async (acao: "cancelar" | "reativar" | "trocar", periodo?: Periodo) => {
    setOcupado(true);
    try {
      const r = await alterar({ data: { acao, periodo } });
      if ("error" in r) throw new Error(r.error);
      toast.success(
        acao === "cancelar" ? "Assinatura cancelada ao fim do período" : acao === "reativar" ? "Assinatura reativada" : "Forma de pagamento alterada",
      );
      await atualizar();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setOcupado(false);
    }
  };

  const abrirGerenciar = async () => {
    setOcupado(true);
    try {
      const r = await portal({ data: { returnUrl: window.location.href } });
      if ("error" in r) throw new Error(r.error);
      window.open(r.url, "_blank");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setOcupado(false);
    }
  };

  const escolherPlano = (p: Periodo) => {
    if (ativa) void executar("trocar", p);
    else setCheckoutPlano(p);
  };

  useEffect(() => {
    if (q.isPending || q.isError) return;
    const escolhido = localStorage.getItem("barbrix_plano");
    if (!isPeriodo(escolhido)) return;
    localStorage.removeItem("barbrix_plano");
    if (!ativa) setCheckoutPlano(escolhido);
  }, [q.isPending, q.isError, ativa]);

  const proximaCobranca = a?.cancel_at_period_end
    ? `Acesso até ${dataBR(a.current_period_end)} (não renova)`
    : a?.status === "trialing"
      ? `Teste grátis até ${dataBR(a.trial_ends_at)}`
      : temStripe
        ? `Próxima cobrança em ${dataBR(a!.current_period_end)}`
        : "Sem cobrança ativa";

  const diasCarencia = a?.past_due_desde
    ? Math.max(0, 5 - Math.floor((Date.now() - new Date(a.past_due_desde).getTime()) / 86_400_000))
    : null;
  const semPagamento = !ativa;
  const max = s?.limites.max_barbeiros ?? null;
  const usoPct = s && max ? Math.min(100, Math.round((s.barbeiros_ativos / max) * 100)) : 0;

  let faixa: { tom: string; titulo: string; texto: string; acao?: React.ReactNode } | null = null;
  if (s && a?.status === "past_due") {
    faixa = {
      tom: "border-destructive/40 bg-destructive/10",
      titulo: "Pagamento pendente",
      texto: `Não conseguimos cobrar seu cartão. ${diasCarencia !== null ? `Restam ${diasCarencia} dia(s) de carência` : "Você está em carência"} antes do painel entrar em modo leitura.`,
      acao: temStripe ? <Button size="sm" className="rounded-full" disabled={ocupado} onClick={abrirGerenciar}>Atualizar cartão</Button> : undefined,
    };
  } else if (s && ativa && a!.cancel_at_period_end) {
    faixa = {
      tom: "border-warning/40 bg-warning/10",
      titulo: "Cancelamento agendado",
      texto: `Seu acesso continua até ${dataBR(a!.current_period_end)}. Depois, o painel fica em modo leitura.`,
      acao: <Button size="sm" variant="outline" className="rounded-full" disabled={ocupado} onClick={() => executar("reativar")}>Manter assinatura</Button>,
    };
  } else if (s && ativa) {
    faixa = {
      tom: "border-success/40 bg-success/10",
      titulo: a!.status === "trialing" ? "Período de teste ativo" : "Assinatura ativa",
      texto: a!.status === "trialing" ? `Teste até ${dataBR(a!.trial_ends_at)}.` : `Próxima cobrança em ${dataBR(a!.current_period_end)}${infoPlano ? `: ${brl(infoPlano.total)}` : ""}.`,
    };
  } else if (s) {
    faixa = {
      tom: "border-brand bg-brand-soft",
      titulo: "Falta só o pagamento",
      texto: `Escolha como pagar abaixo para liberar seu painel e sua página de agendamento. Mensal ${brl(PERIODOS.mensal.total)} ou anual ${brl(PERIODOS.anual.total)} (${PERIODOS.anual.descontoPct}% de desconto), com as mesmas funções.`,
    };
  }

  const faq: [string, string][] = [
    ["Como cancelo?", "Aqui mesmo, em “Cancelar assinatura”. Você mantém o acesso até o fim do período já pago."],
    ["O que acontece com meus dados?", "Nada é apagado. Sem assinatura, o painel fica em modo leitura e a página pública fica indisponível até você voltar."],
    ["Muda alguma função entre mensal e anual?", "Não. Os dois têm todas as funções; só muda a frequência da cobrança."],
    ["Posso trocar o período?", "Sim, a qualquer momento. A troca vale na hora e a diferença é ajustada na próxima fatura."],
    ["Quais formas de pagamento?", "Cartão de crédito, com pagamento seguro processado pelo Stripe."],
  ];

  return (
    <>
      <PaymentTestModeBanner />
      <PageHeader titulo="Assinatura" sub="Plano do seu negócio no Marrqá." />
      {q.isError && (
        <div className="mb-6 flex gap-3 rounded-2xl border border-destructive/40 bg-destructive/10 p-4 text-sm">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
          <div><p className="font-semibold">Não foi possível carregar sua assinatura</p><p className="text-muted-foreground">Os pagamentos ainda não estão configurados neste ambiente. Tente de novo mais tarde.</p></div>
        </div>
      )}

      {q.isPending ? (
        <Skeleton className="mb-6 h-20 rounded-2xl" />
      ) : faixa && (
        <div className={`mb-6 flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between ${faixa.tom}`}>
          <div className="flex gap-3">
            {a?.status === "past_due" ? <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" /> : <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-foreground" />}
            <div>
              <p className="font-semibold">{faixa.titulo}</p>
              <p className="text-sm text-muted-foreground">{faixa.texto}</p>
            </div>
          </div>
          {faixa.acao}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-border bg-card p-5 sm:p-6 lg:col-span-2">
          {q.isPending ? (
            <div className="space-y-3">
              <Skeleton className="h-6 w-24 rounded-full" />
              <Skeleton className="h-10 w-40" />
              <Skeleton className="h-4 w-56" />
              <Skeleton className="h-24 w-full" />
            </div>
          ) : (
            <>
              {s?.acesso_livre && (
                <p className="mb-4 rounded-lg border border-brand/30 bg-brand/10 px-4 py-3 text-sm">
                  Acesso liberado gratuitamente por tempo limitado. Você pode usar todas as funções sem assinar.
                </p>
              )}
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Seu plano</p>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-2xl font-bold">{semPagamento ? "Nenhum plano" : `Marrqá ${infoPlano?.nome ?? ""}`}</h2>
                    {a && <Badge variant="outline">{statusTexto[a.status] ?? a.status}</Badge>}
                    {s?.acesso === "leitura" && <Badge variant="destructive">Modo leitura</Badge>}
                  </div>
                  {!semPagamento && infoPlano && (
                    <p className="mt-1 font-display text-3xl font-bold">
                      {brl(infoPlano.total)}<span className="text-base font-medium text-muted-foreground">{infoPlano.id === "anual" ? "/ano" : infoPlano.id === "bimestral" ? "/2 meses" : "/mês"}</span>
                    </p>
                  )}
                  <p className="mt-1 text-sm text-muted-foreground">{proximaCobranca}</p>
                </div>
                <CreditCard className="h-6 w-6 shrink-0 text-muted-foreground" />
              </div>

              {s && (
                <div className="mt-5 rounded-xl bg-muted/50 p-4">
                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2 font-medium"><Users className="h-4 w-4" /> Profissionais ativos</span>
                    <span>{s.barbeiros_ativos}{max ? ` de ${max}` : " · sem limite"}</span>
                  </div>
                  {max && <Progress value={usoPct} className="mt-2 h-2" />}
                </div>
              )}

              {!semPagamento && infoPlano && (
                <ul className="mt-5 grid gap-2 text-sm sm:grid-cols-2">
                  {FUNCOES_PLANO.map((i) => (
                    <li key={i} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-success" /> {i}</li>
                  ))}
                </ul>
              )}

              {temStripe && (
                <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                  <Button variant="outline" className="rounded-full" disabled={ocupado} onClick={abrirGerenciar}>
                    Atualizar cartão e faturas <ExternalLink className="ml-1 h-3.5 w-3.5" />
                  </Button>
                </div>
              )}
            </>
          )}
        </div>

        <div className="rounded-2xl border border-border bg-card p-5 sm:p-6">
          <h2 className="font-display text-lg font-semibold">Faturas</h2>
          {q.isPending && <div className="mt-4 space-y-2"><Skeleton className="h-10" /><Skeleton className="h-10" /></div>}
          {q.data && q.data.faturas.length === 0 && (
            <p className="mt-3 text-sm text-muted-foreground">Nenhuma fatura ainda.</p>
          )}
          <ul className="mt-3 divide-y divide-border">
            {q.data?.faturas.map((f) => (
              <li key={f.id} className="flex items-center justify-between gap-2 py-3 text-sm">
                <div>
                  <p className="font-medium">{dataBR(f.data)}</p>
                  <Badge variant={f.status === "paid" ? "secondary" : f.status === "open" ? "destructive" : "outline"} className="mt-1">
                    {faturaTexto[f.status ?? ""] ?? f.status}
                  </Badge>
                </div>
                <div className="flex items-center gap-1">
                  <span className="font-medium">{brl(f.valor)}</span>
                  {(f.pdf || f.url) && (
                    <Button size="icon" variant="ghost" asChild aria-label={`Baixar fatura de ${dataBR(f.data)}`}>
                      <a href={(f.pdf || f.url)!} target="_blank" rel="noopener noreferrer"><Download className="h-4 w-4" /></a>
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <section id="planos" className="mt-8">
        <h2 className="font-display text-xl font-semibold">{semPagamento ? "Escolha como pagar" : "Forma de pagamento"}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {ativa ? "A troca vale na hora; a diferença é ajustada na próxima fatura." : "Cancele quando quiser. Nenhum dado é apagado."}
        </p>
        <div className="mt-6">
          <PlanosPeriodos
            atual={periodoAtual}
            acao={(p, ehAtual, destaque) => (
              <Button className="w-full rounded-full" variant={ehAtual ? "outline" : destaque ? "default" : "secondary"} disabled={ehAtual || ocupado || q.isPending} onClick={() => escolherPlano(p.id)}>
                {ehAtual ? "Plano atual" : ativa ? `Mudar para ${p.nome}` : `Assinar ${p.nome}`}
              </Button>
            )}
          />
          <div className="mt-4 flex flex-col items-start justify-between gap-3 rounded-2xl border border-border bg-card p-5 sm:flex-row sm:items-center">
            <div>
              <p className="font-display text-lg font-semibold">Sob medida</p>
              <p className="text-sm text-muted-foreground">Redes, franquias e necessidades especiais, com condições combinadas com você.</p>
            </div>
            <Button asChild variant="outline" className="rounded-full">
              <a href={`https://wa.me/${WHATSAPP_COMERCIAL}?text=${encodeURIComponent(`Olá! Quero um plano sob medida para a ${barbearia.nome}.`)}`} target="_blank" rel="noopener noreferrer">
                <MessageCircle className="mr-1 h-4 w-4" /> Falar no WhatsApp
              </a>
            </Button>
          </div>
        </div>
      </section>

      <section className="mt-8">
        <h2 className="flex items-center gap-2 font-display text-xl font-semibold"><HelpCircle className="h-5 w-5" /> Perguntas frequentes</h2>
        <div className="mt-3 divide-y divide-border rounded-2xl border border-border bg-card">
          {faq.map(([p, r]) => (
            <details key={p} className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between p-4 text-sm font-medium">
                {p} <ChevronDown className="h-4 w-4 shrink-0 transition group-open:rotate-180" />
              </summary>
              <p className="px-4 pb-4 text-sm text-muted-foreground">{r}</p>
            </details>
          ))}
        </div>
      </section>

      {ativa && !a!.cancel_at_period_end && (
        <div className="mt-8 text-center sm:text-right">
          <Button variant="link" className="text-muted-foreground hover:text-destructive" disabled={ocupado} onClick={() => setCancelar(true)}>
            Cancelar assinatura
          </Button>
        </div>
      )}
      <Dialog open={!!checkoutPlano} onOpenChange={(o) => !o && setCheckoutPlano(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="font-display">Assinar Marrqá {checkoutPlano ? PERIODOS[checkoutPlano].nome : ""}</DialogTitle>
            <DialogDescription>Pagamento seguro processado pelo Stripe.</DialogDescription>
          </DialogHeader>
          {checkoutPlano && (
            <EmbeddedCheckoutProvider
              key={checkoutPlano}
              stripe={getStripe()}
              options={{
                fetchClientSecret: async () => {
                  const r = await checkout({
                    data: {
                      periodo: checkoutPlano,
                      returnUrl: `${window.location.origin}/painel/assinatura?session_id={CHECKOUT_SESSION_ID}`,
                    },
                  });
                  if ("error" in r) {
                    toast.error(r.error);
                    throw new Error(r.error);
                  }
                  return r.clientSecret;
                },
              }}
            >
              <EmbeddedCheckout />
            </EmbeddedCheckoutProvider>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={cancelar}
        onOpenChange={setCancelar}
        titulo="Cancelar assinatura?"
        descricao={`Você continua com acesso até ${dataBR(a?.current_period_end)}. Depois disso você perde a agenda online, a loja e o Atendente IA: o painel fica em modo leitura e a página pública fica indisponível. Nenhum dado é apagado.`}
        onConfirm={() => {
          setCancelar(false);
          void executar("cancelar");
        }}
      />
    </>
  );
}
