import { Link } from "@tanstack/react-router";
import { AlertTriangle, Lock } from "lucide-react";
import { useTenant } from "@/lib/tenant";
import { dataBR, useSituacao } from "@/lib/assinatura";

export function AvisoAssinatura() {
  const { barbearia } = useTenant();
  const { data } = useSituacao(barbearia.id);
  if (!data || data.acesso === "liberado") return null;
  const carencia = data.acesso === "carencia";
  const fim = data.assinatura?.past_due_desde
    ? new Date(new Date(data.assinatura.past_due_desde).getTime() + 5 * 86400000).toISOString()
    : null;
  return (
    <div
      className={`mb-5 flex flex-wrap items-center gap-3 rounded-2xl border p-4 text-sm ${
        carencia ? "border-warning/40 bg-warning/10" : "border-destructive/40 bg-destructive/10"
      }`}
    >
      {carencia ? <AlertTriangle className="h-5 w-5 shrink-0" /> : <Lock className="h-5 w-5 shrink-0" />}
      <p className="min-w-0 flex-1">
        {carencia
          ? `Não conseguimos cobrar sua assinatura. Atualize o pagamento até ${dataBR(fim)} para não perder o acesso.`
          : "Sua assinatura está inativa. O painel está em modo leitura e sua página pública aparece como indisponível. Nenhum dado foi apagado."}
      </p>
      <Link to="/painel/assinatura" className="rounded-full bg-foreground px-4 py-1.5 font-medium text-background">
        {carencia ? "Atualizar pagamento" : "Reativar"}
      </Link>
    </div>
  );
}

export function BotaoUpgrade({ texto = "Fazer upgrade para o Pro" }: { texto?: string }) {
  return (
    <Link to="/painel/assinatura" className="text-sm font-medium text-brand underline underline-offset-4">
      {texto}
    </Link>
  );
}
