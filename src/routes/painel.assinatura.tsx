import { createFileRoute } from "@tanstack/react-router";
import { Check, CreditCard, Download } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/painel/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { brl } from "@/lib/mock-data";
import { useTenant } from "@/lib/tenant";

export const Route = createFileRoute("/painel/assinatura")({
  head: () => ({
    meta: [
      { title: "Assinatura — Barbrix" },
      {
        name: "description",
        content: "Veja seu plano atual, faturas e gerencie a assinatura mensal da barbearia.",
      },
      { property: "og:title", content: "Assinatura — Barbrix" },
      { property: "og:description", content: "Plano atual, faturas e gestão da assinatura." },
    ],
  }),
  component: Assinatura,
});

const faturas = [
  { data: "01/08/2026", valor: 50, status: "Paga" },
  { data: "01/07/2026", valor: 50, status: "Paga" },
  { data: "01/06/2026", valor: 50, status: "Paga" },
];

function Assinatura() {
  const { barbearia } = useTenant();
  return (
    <>
      <PageHeader titulo="Assinatura" sub="Plano da sua barbearia no Barbrix." />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-brand bg-card p-6 shadow-[var(--shadow-lift)] lg:col-span-2">
          <div className="flex items-start justify-between">
            <div>
              <Badge className="bg-brand text-brand-foreground capitalize">{barbearia.plano}</Badge>
              <h2 className="mt-3 font-display text-3xl font-bold">
                {brl(50)}
                <span className="text-base font-medium text-muted-foreground">/mês</span>
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Próxima cobrança em 01/09/2026 · cartão final 4242
              </p>
            </div>
            <CreditCard className="h-6 w-6 text-muted-foreground" />
          </div>
          <ul className="mt-6 grid gap-2 text-sm sm:grid-cols-2">
            {["Agenda ilimitada", "Página pública com sua marca", "Até 5 barbeiros", "Loja de produtos"].map(
              (i) => (
                <li key={i} className="flex gap-2">
                  <Check className="mt-0.5 h-4 w-4 text-success" /> {i}
                </li>
              ),
            )}
          </ul>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button
              className="rounded-full"
              onClick={() => toast("Portal de cobrança será conectado na Fase 2")}
            >
              Gerenciar assinatura
            </Button>
            <Button variant="outline" className="rounded-full" onClick={() => toast("Upgrade (mock)")}>
              Migrar para o Pro
            </Button>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-6">
          <h2 className="font-display text-lg font-semibold">Faturas</h2>
          <ul className="mt-4 divide-y divide-border">
            {faturas.map((f) => (
              <li key={f.data} className="flex items-center justify-between py-3 text-sm">
                <div>
                  <p className="font-medium">{f.data}</p>
                  <p className="text-xs text-muted-foreground">{f.status}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span>{brl(f.valor)}</span>
                  <Button size="icon" variant="ghost" aria-label="Baixar fatura">
                    <Download className="h-4 w-4" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </>
  );
}