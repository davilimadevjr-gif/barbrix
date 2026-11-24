import { Link } from "@tanstack/react-router";
import { AlertTriangle } from "lucide-react";
import { useTenant } from "@/lib/tenant";

/** Destaca no painel o que deixa a página pública sem horários para oferecer. */
export function AvisosAgenda() {
  const { servicos, barbeiros, barbeiroServicos, barbeiroHorarios, carregando } = useTenant();
  if (carregando) return null;
  const semBarbeiro = servicos.filter((s) => !barbeiroServicos.some((v) => v.servico_id === s.id));
  const semExpediente = barbeiros.filter((b) => !barbeiroHorarios.some((h) => h.barbeiro_id === b.id));
  if (semBarbeiro.length === 0 && semExpediente.length === 0) return null;
  return (
    <div
      role="alert"
      className="mb-6 rounded-2xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive"
    >
      <p className="flex items-center gap-2 font-semibold">
        <AlertTriangle className="h-4 w-4" /> Há itens sem horário para oferecer aos clientes
      </p>
      <ul className="mt-2 list-disc space-y-1 pl-6">
        {semBarbeiro.map((s) => (
          <li key={s.id}>
            Serviço “{s.nome}” não tem nenhum profissional.{" "}
            <Link to="/painel/servicos" className="font-medium underline">
              Escolher profissionais
            </Link>
          </li>
        ))}
        {semExpediente.map((b) => (
          <li key={b.id}>
            {b.nome} está sem expediente.{" "}
            <Link to="/painel/horarios" className="font-medium underline">
              Configurar expediente
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
