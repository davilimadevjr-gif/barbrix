import { Link } from "@tanstack/react-router";
import { AlertTriangle, ChevronDown } from "lucide-react";
import { useTenant } from "@/lib/tenant";

/** Destaca no painel o que deixa a página pública sem horários para oferecer. */
export function AvisosAgenda() {
  const { servicos, barbeiros, barbeiroServicos, barbeiroHorarios, carregando } = useTenant();
  if (carregando) return null;
  const itens = [
    ...servicos
      .filter((s) => !barbeiroServicos.some((v) => v.servico_id === s.id))
      .map((s) => ({ id: s.id, texto: `“${s.nome}” não tem profissional`, to: "/painel/servicos", acao: "Escolher" }) as const),
    ...barbeiros
      .filter((b) => !barbeiroHorarios.some((h) => h.barbeiro_id === b.id))
      .map((b) => ({ id: b.id, texto: `${b.nome} está sem expediente`, to: "/painel/horarios", acao: "Configurar" }) as const),
  ];
  if (itens.length === 0) return null;
  return (
    <details role="alert" className="group mb-5 rounded-2xl border border-warning/50 bg-warning/10 text-sm">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
        <AlertTriangle className="h-5 w-5 shrink-0" />
        <span className="min-w-0 flex-1 font-medium">
          {itens.length === 1 ? "1 item não aparece" : `${itens.length} itens não aparecem`} para o cliente agendar
        </span>
        <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" />
      </summary>
      <ul className="divide-y divide-warning/30 border-t border-warning/30 px-4">
        {itens.map((i) => (
          <li key={i.id} className="flex items-center justify-between gap-3 py-2.5">
            <span className="min-w-0">{i.texto}</span>
            <Link to={i.to} className="shrink-0 font-semibold underline underline-offset-4">{i.acao}</Link>
          </li>
        ))}
      </ul>
    </details>
  );
}
