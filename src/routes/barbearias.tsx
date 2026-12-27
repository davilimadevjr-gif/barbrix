import { createFileRoute } from "@tanstack/react-router";
import { headVendas, PaginaVendas } from "@/components/vendas/pagina-vendas";
import { PAGINAS } from "@/lib/vendas";

export const Route = createFileRoute("/barbearias")({
  head: headVendas(PAGINAS.barbearia),
  component: () => <PaginaVendas c={PAGINAS.barbearia} />,
});
