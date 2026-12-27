import { createFileRoute } from "@tanstack/react-router";
import { headVendas, PaginaVendas } from "@/components/vendas/pagina-vendas";
import { PAGINAS } from "@/lib/vendas";

export const Route = createFileRoute("/saloes-de-beleza")({
  head: headVendas(PAGINAS.salao),
  component: () => <PaginaVendas c={PAGINAS.salao} />,
});
