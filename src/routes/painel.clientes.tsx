import { createFileRoute } from "@tanstack/react-router";
import { MessageCircle } from "lucide-react";
import { PageHeader } from "@/components/painel/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { brl } from "@/lib/mock-data";
import { useTenant } from "@/lib/tenant";
import { useState } from "react";

export const Route = createFileRoute("/painel/clientes")({
  head: () => ({
    meta: [
      { title: "Clientes — Barbrix" },
      {
        name: "description",
        content: "Base de clientes da barbearia com histórico de agendamentos e compras.",
      },
      { property: "og:title", content: "Clientes — Barbrix" },
      { property: "og:description", content: "Histórico de agendamentos e compras por cliente." },
    ],
  }),
  component: Clientes,
});

function Clientes() {
  const { clientes } = useTenant();
  const [busca, setBusca] = useState("");
  const lista = clientes.filter((c) =>
    c.nome.toLowerCase().includes(busca.toLowerCase()),
  );

  return (
    <>
      <PageHeader titulo="Clientes" sub={`${clientes.length} clientes cadastrados`} />
      <Input
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        placeholder="Buscar cliente..."
        className="mb-5 max-w-sm"
      />
      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-soft)]">
        <table className="w-full text-sm">
          <thead className="bg-muted/60 text-left text-muted-foreground">
            <tr>
              <th className="px-5 py-3 font-medium">Cliente</th>
              <th className="hidden px-5 py-3 font-medium sm:table-cell">WhatsApp</th>
              <th className="px-5 py-3 font-medium">Visitas</th>
              <th className="hidden px-5 py-3 font-medium md:table-cell">Último corte</th>
              <th className="px-5 py-3 text-right font-medium">Total gasto</th>
              <th />
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {lista.map((c) => (
              <tr key={c.id}>
                <td className="px-5 py-4 font-medium">{c.nome}</td>
                <td className="hidden px-5 py-4 text-muted-foreground sm:table-cell">
                  {c.whatsapp}
                </td>
                <td className="px-5 py-4">{c.visitas}</td>
                <td className="hidden px-5 py-4 text-muted-foreground md:table-cell">
                  {c.ultimo_corte}
                </td>
                <td className="px-5 py-4 text-right">{brl(c.gasto_total)}</td>
                <td className="px-3 py-4">
                  <Button size="icon" variant="ghost" aria-label="Mensagem">
                    <MessageCircle className="h-4 w-4" />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}