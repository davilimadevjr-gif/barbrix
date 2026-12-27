import { createFileRoute } from "@tanstack/react-router";
import { headVendas, PaginaVendas } from "@/components/vendas/pagina-vendas";
import { PAGINAS } from "@/lib/vendas";

export const Route = createFileRoute("/clinicas-de-estetica")({
  head: headVendas(PAGINAS.estetica),
  component: () => <PaginaVendas c={PAGINAS.estetica} />,
});
