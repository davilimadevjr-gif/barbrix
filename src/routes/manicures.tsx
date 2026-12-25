import { createFileRoute } from "@tanstack/react-router";
import { headVendas, PaginaVendas } from "@/components/vendas/pagina-vendas";
import { PAGINAS } from "@/lib/vendas";

export const Route = createFileRoute("/manicures")({
  head: headVendas(PAGINAS.manicure),
  component: () => <PaginaVendas c={PAGINAS.manicure} />,
});
