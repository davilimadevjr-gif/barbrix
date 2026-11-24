import { Link } from "@tanstack/react-router";
import { ArrowLeft, CircleHelp } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export const FORMAS_PAG: Record<string, string> = { pix: "Pix", dinheiro: "Dinheiro", credito: "Crédito", debito: "Débito", outro: "Outro" };
export const sel = "h-11 w-full rounded-md border border-input bg-background px-3 text-sm";

export const dataCurta = (d: string | null | undefined) =>
  d ? new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" }).replace(".", "") : "—";

export function Cabecalho({ titulo, ajuda, acao }: { titulo: string; ajuda: string; acao?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center gap-3">
      <Link to="/painel/clube" aria-label="Voltar" className="rounded-full p-1.5 hover:bg-muted"><ArrowLeft className="h-5 w-5" /></Link>
      <h1 className="flex-1 font-display text-2xl font-bold tracking-tight">{titulo}</h1>
      <Popover>
        <PopoverTrigger className="flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm font-medium hover:bg-muted">
          <CircleHelp className="h-4 w-4" /> Como funciona
        </PopoverTrigger>
        <PopoverContent className="w-80 text-sm leading-relaxed">{ajuda}</PopoverContent>
      </Popover>
      {acao}
    </div>
  );
}

export function Abas<T extends string>({ abas, ativa, onAba }: { abas: [T, string][]; ativa: T; onAba: (a: T) => void }) {
  return (
    <nav className="flex gap-1 border-b border-border md:flex-col md:gap-0 md:border-b-0 md:border-r md:pr-4">
      {abas.map(([k, t]) => (
        <button key={k} type="button" onClick={() => onAba(k)}
          className={`border-b-2 px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide md:border-b-0 md:border-l-4 md:py-4 ${ativa === k ? "border-foreground text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
          {t}
        </button>
      ))}
    </nav>
  );
}

export function Selo({ ativo, texto }: { ativo: boolean; texto: string }) {
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold uppercase ${ativo ? "bg-success/15 text-success" : "bg-muted text-muted-foreground"}`}>{texto}</span>;
}
