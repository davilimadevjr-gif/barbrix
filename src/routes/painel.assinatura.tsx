import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Check, CreditCard, Download } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/painel/page-header";
import { ConfirmDialog } from "@/components/painel/form-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { brl, type Plano } from "@/lib/tipos";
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

// Faturas reais chegam quando a cobrança for ligada; até lá, lista vazia.
const faturas: { data: string; valor: number; status: string }[] = [];

const planos: { id: Plano; nome: string; preco: number; itens: string[] }[] = [
  {
    id: "trial",
    nome: "Teste grátis",
    preco: 0,
    itens: ["14 dias", "1 barbeiro", "Agenda básica"],
  },
  {
    id: "mensal",
    nome: "Mensal",
    preco: 50,
    itens: ["Agenda ilimitada", "Página pública", "Até 5 barbeiros", "Loja de produtos"],
  },
  {
    id: "pro",
    nome: "Pro",
    preco: 90,
    itens: ["Barbeiros ilimitados", "Relatórios avançados", "Domínio próprio", "Suporte prioritário"],
  },
];

function Assinatura() {
  const { barbearia, salvarBarbearia } = useTenant();
  const [trocar, setTrocar] = useState(false);
  const [cancelar, setCancelar] = useState(false);
  const atual = planos.find((p) => p.id === barbearia.plano) ?? planos[1]!;

  return (
    <>
      <PageHeader titulo="Assinatura" sub="Plano da sua barbearia no Barbrix." />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-brand bg-card p-6 shadow-[var(--shadow-lift)] lg:col-span-2">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4">
            <div className="min-w-0">
              <Badge className="bg-brand text-brand-foreground capitalize">{atual.nome}</Badge>
              <h2 className="mt-3 font-display text-3xl font-bold">
                {brl(atual.preco)}
                <span className="text-base font-medium text-muted-foreground">/mês</span>
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Cobrança automática ainda não ativada.
              </p>
            </div>
            <CreditCard className="h-6 w-6 shrink-0 text-muted-foreground" />
          </div>
          <ul className="mt-6 grid gap-2 text-sm sm:grid-cols-2">
            {atual.itens.map((i) => (
              <li key={i} className="flex gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" /> {i}
              </li>
            ))}
          </ul>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button className="rounded-full" onClick={() => setTrocar(true)}>
              Trocar de plano
            </Button>
            <Button
              variant="outline"
              className="rounded-full"
              onClick={() => toast("A cobrança por cartão ainda não está disponível.")}
            >
              Atualizar cartão
            </Button>
            <Button
              variant="ghost"
              className="rounded-full text-destructive"
              onClick={() => setCancelar(true)}
            >
              Cancelar assinatura
            </Button>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-6">
          <h2 className="font-display text-lg font-semibold">Faturas</h2>
          {faturas.length === 0 && (
            <p className="mt-4 rounded-xl border border-dashed border-border p-5 text-center text-sm text-muted-foreground">
              Nenhuma fatura ainda. Elas aparecem aqui quando a cobrança for ativada.
            </p>
          )}
          <ul className="mt-4 divide-y divide-border">
            {faturas.map((f) => (
              <li key={f.data} className="flex items-center justify-between py-3 text-sm">
                <div>
                  <p className="font-medium">{f.data}</p>
                  <p className="text-xs text-muted-foreground">{f.status}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span>{brl(f.valor)}</span>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Baixar fatura de ${f.data}`}
                    onClick={() => toast.success(`Fatura ${f.data} baixada (mock)`)}
                  >
                    <Download className="h-4 w-4" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <Dialog open={trocar} onOpenChange={setTrocar}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-display">Escolha seu plano</DialogTitle>
            <DialogDescription>A troca vale a partir da próxima cobrança.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-3">
            {planos.map((p) => (
              <div
                key={p.id}
                className={`rounded-2xl border p-4 ${
                  p.id === barbearia.plano ? "border-brand bg-brand-soft" : "border-border"
                }`}
              >
                <p className="font-display font-semibold">{p.nome}</p>
                <p className="mt-1 font-display text-2xl font-bold">{brl(p.preco)}</p>
                <ul className="mt-3 space-y-1 text-xs text-muted-foreground">
                  {p.itens.map((i) => (
                    <li key={i}>· {i}</li>
                  ))}
                </ul>
                <Button
                  className="mt-4 w-full rounded-full"
                  variant={p.id === barbearia.plano ? "outline" : "default"}
                  disabled={p.id === barbearia.plano}
                  onClick={() => {
                    salvarBarbearia({ plano: p.id });
                    setTrocar(false);
                    toast.success(`Plano alterado para ${p.nome}`);
                  }}
                >
                  {p.id === barbearia.plano ? "Plano atual" : "Selecionar"}
                </Button>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={cancelar}
        onOpenChange={setCancelar}
        titulo="Cancelar assinatura?"
        descricao="Sua página pública fica indisponível ao fim do período já pago."
        onConfirm={() => {
          salvarBarbearia({ plano: "trial" });
          setCancelar(false);
          toast("Assinatura cancelada — você voltou para o teste grátis");
        }}
      />
    </>
  );
}
