import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, CreditCard, ExternalLink, FileText, MessageCircle } from "lucide-react";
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
      { title: "Assinatura — Barbrix" },
      { name: "description", content: "Plano atual, próxima cobrança, faturas e gestão da assinatura do estabelecimento." },
      { property: "og:title", content: "Assinatura — Barbrix" },
      { property: "og:description", content: "Plano atual, faturas e gestão da assinatura." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Assinatura,
});

type PlanoPago = "mensal" | "pro";
const planos: { id: PlanoPago; nome: string; preco: number; itens: string[] }[] = [
  {
    id: "mensal",
    nome: "Mensal",
    preco: 50,
    itens: ["Agenda ilimitada", "Página pública", "Até 5 profissionais ativos", "Loja de produtos", "Suporte por WhatsApp"],
  },
  {
    id: "pro",
    nome: "Pro",
    preco: 120,
    itens: [
      "Tudo do Mensal",
      "Profissionais ilimitados",
      "Relatórios de faturamento",
      "Comissão automática por produto",
      "Multi-unidades",
      "Atendente IA com cota maior",
    ],
  },
];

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
  const [escolher, setEscolher] = useState(false);
  const [checkoutPlano, setCheckoutPlano] = useState<PlanoPago | null>(null);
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
  const planoAtual = s?.plano_vigente ?? "trial";
  const infoPlano = planos.find((p) => p.id === planoAtual);

  const atualizar = async () => {
    await qc.invalidateQueries({ queryKey: ["assinatura", barbearia.id] });
    await qc.invalidateQueries({ queryKey: ["situacao-assinatura", barbearia.id] });
    await qc.invalidateQueries({ queryKey: ["minha-barbearia"] });
  };

  const executar = async (acao: "cancelar" | "reativar" | "trocar", plano?: PlanoPago) => {
    setOcupado(true);
    try {
      const r = await alterar({ data: { acao, plano } });
      if ("error" in r) throw new Error(r.error);
      toast.success(
        acao === "cancelar" ? "Assinatura cancelada ao fim do período" : acao === "reativar" ? "Assinatura reativada" : "Plano alterado",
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

  const escolherPlano = (p: PlanoPago) => {
    setEscolher(false);
    if (ativa) void executar("trocar", p);
    else setCheckoutPlano(p);
  };

  useEffect(() => {
    if (q.isPending || q.isError) return;
    const escolhido = localStorage.getItem("barbrix_plano");
    if (escolhido !== "mensal" && escolhido !== "pro") return;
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

  return (
    <>
      <PaymentTestModeBanner />
      <PageHeader titulo="Assinatura" sub="Plano do seu negócio no Barbrix." />
      {s?.acesso === "leitura" && !a?.stripe_subscription_id && (
        <div className="mb-5 rounded-2xl border border-brand bg-brand-soft p-4 text-sm">
          Falta só o pagamento. Escolha um plano para liberar seu painel e sua página de agendamento.
        </div>
      )}
      {q.isError && <p className="mb-4 text-sm text-destructive">{(q.error as Error).message}</p>}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-brand bg-card p-6 shadow-[var(--shadow-lift)] lg:col-span-2">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap gap-2">
                <Badge className="bg-brand text-brand-foreground">{s?.limites.nome ?? "…"}</Badge>
                {a && <Badge variant="outline">{statusTexto[a.status] ?? a.status}</Badge>}
                {s?.acesso === "leitura" && <Badge variant="destructive">Modo leitura</Badge>}
              </div>
              <h2 className="mt-3 font-display text-3xl font-bold">
                {infoPlano ? brl(infoPlano.preco) : brl(0)}
                <span className="text-base font-medium text-muted-foreground">/mês</span>
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">{q.isPending ? "Carregando…" : proximaCobranca}</p>
            </div>
            <CreditCard className="h-6 w-6 shrink-0 text-muted-foreground" />
          </div>
          <ul className="mt-6 grid gap-2 text-sm sm:grid-cols-2">
            {(infoPlano?.itens ?? ["Todos os recursos liberados durante o teste", "Profissionais ilimitados no teste"]).map((i) => (
              <li key={i} className="flex gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" /> {i}
              </li>
            ))}
          </ul>
          {s && (
            <p className="mt-4 text-xs text-muted-foreground">
              Barbeiros ativos: {s.barbeiros_ativos}
              {s.limites.max_barbeiros ? ` de ${s.limites.max_barbeiros}` : " (sem limite)"}
            </p>
          )}
          <div className="mt-6 flex flex-wrap gap-3">
            <Button className="rounded-full" disabled={ocupado || q.isPending} onClick={() => setEscolher(true)}>
              {ativa ? "Trocar plano" : "Assinar um plano"}
            </Button>
            {temStripe && (
              <Button variant="outline" className="rounded-full" disabled={ocupado} onClick={abrirGerenciar}>
                Atualizar cartão e faturas <ExternalLink className="ml-1 h-3.5 w-3.5" />
              </Button>
            )}
            {ativa && !a!.cancel_at_period_end && (
              <Button variant="ghost" className="rounded-full text-destructive" disabled={ocupado} onClick={() => setCancelar(true)}>
                Cancelar assinatura
              </Button>
            )}
            {ativa && a!.cancel_at_period_end && (
              <Button variant="outline" className="rounded-full" disabled={ocupado} onClick={() => executar("reativar")}>
                Manter assinatura
              </Button>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-6">
          <h2 className="font-display text-lg font-semibold">Faturas</h2>
          {q.data && q.data.faturas.length === 0 && (
            <p className="mt-4 rounded-xl border border-dashed border-border p-5 text-center text-sm text-muted-foreground">
              Nenhuma fatura ainda. Elas aparecem aqui após a primeira cobrança.
            </p>
          )}
          <ul className="mt-4 divide-y divide-border">
            {q.data?.faturas.map((f) => (
              <li key={f.id} className="flex items-center justify-between gap-2 py-3 text-sm">
                <div>
                  <p className="font-medium">{dataBR(f.data)}</p>
                  <p className="text-xs text-muted-foreground">{faturaTexto[f.status ?? ""] ?? f.status}</p>
                </div>
                <div className="flex items-center gap-1">
                  <span>{brl(f.valor)}</span>
                  {(f.pdf || f.url) && (
                    <Button size="icon" variant="ghost" asChild aria-label={`Abrir fatura de ${dataBR(f.data)}`}>
                      <a href={(f.pdf || f.url)!} target="_blank" rel="noopener noreferrer">
                        <FileText className="h-4 w-4" />
                      </a>
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <Dialog open={escolher} onOpenChange={setEscolher}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="font-display">Escolha seu plano</DialogTitle>
            <DialogDescription>
              {ativa ? "A troca vale na hora; a diferença é ajustada na próxima fatura." : "Cancele quando quiser."}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-3">
            {planos.map((p) => {
              const atual = ativa && p.id === planoAtual;
              return (
                <div key={p.id} className={`rounded-2xl border p-4 ${atual ? "border-brand bg-brand-soft" : "border-border"}`}>
                  <p className="font-display font-semibold">{p.nome}</p>
                  <p className="mt-1 font-display text-2xl font-bold">{brl(p.preco)}<span className="text-sm font-medium">/mês</span></p>
                  <ul className="mt-3 space-y-1 text-xs text-muted-foreground">
                    {p.itens.map((i) => <li key={i}>· {i}</li>)}
                  </ul>
                  <Button className="mt-4 w-full rounded-full" variant={atual ? "outline" : "default"} disabled={atual || ocupado} onClick={() => escolherPlano(p.id)}>
                    {atual ? "Plano atual" : ativa ? "Trocar para este" : "Assinar"}
                  </Button>
                </div>
              );
            })}
            <div className="rounded-2xl border border-border p-4">
              <p className="font-display font-semibold">Sob medida</p>
              <p className="mt-1 text-sm text-muted-foreground">Redes, franquias e necessidades especiais.</p>
              <Button asChild variant="outline" className="mt-4 w-full rounded-full">
                <a
                  href={`https://wa.me/${WHATSAPP_COMERCIAL}?text=${encodeURIComponent(`Olá! Quero um plano sob medida para a ${barbearia.nome}.`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <MessageCircle className="mr-1 h-4 w-4" /> Falar no WhatsApp
                </a>
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!checkoutPlano} onOpenChange={(o) => !o && setCheckoutPlano(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="font-display">Assinar plano {planos.find((p) => p.id === checkoutPlano)?.nome}</DialogTitle>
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
                      plano: checkoutPlano,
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
        descricao={`Você continua com acesso até ${dataBR(a?.current_period_end)}. Depois disso o painel fica em modo leitura e a página pública fica indisponível. Nenhum dado é apagado.`}
        onConfirm={() => {
          setCancelar(false);
          void executar("cancelar");
        }}
      />
    </>
  );
}
