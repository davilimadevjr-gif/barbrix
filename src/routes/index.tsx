import { createFileRoute } from "@tanstack/react-router";
import { headVendas, PaginaVendas } from "@/components/vendas/pagina-vendas";
import { PAGINAS } from "@/lib/vendas";

export const Route = createFileRoute("/")({
  head: headVendas(PAGINAS.geral),
  component: () => <PaginaVendas c={PAGINAS.geral} />,
});
