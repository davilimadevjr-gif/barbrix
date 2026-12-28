import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/painel/page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Ofertas } from "@/components/painel/marketing/ofertas";
import { Disparos } from "@/components/painel/marketing/disparos";
import { Avaliacoes, Espera } from "@/components/painel/marketing/retorno";

export const Route = createFileRoute("/painel/marketing")({
  head: () => ({ meta: [{ title: "Marketing — Marrqá" }] }),
  component: Marketing,
});

const ABAS = [
  ["promocoes", "Promoções"],
  ["cupons", "Cupons"],
  ["disparos", "Disparos"],
  ["avaliacoes", "Avaliações"],
  ["espera", "Lista de espera"],
] as const;

function Marketing() {
  return (
    <>
      <PageHeader titulo="Marketing" sub="Promoções, cupons, mensagens, avaliações e fila de espera." />
      <Tabs defaultValue="promocoes">
        <TabsList className="max-w-full justify-start overflow-x-auto">
          {ABAS.map(([v, t]) => <TabsTrigger key={v} value={v}>{t}</TabsTrigger>)}
        </TabsList>
        <TabsContent value="promocoes" className="mt-4"><Ofertas tipo="promocoes" /></TabsContent>
        <TabsContent value="cupons" className="mt-4"><Ofertas tipo="cupons" /></TabsContent>
        <TabsContent value="disparos" className="mt-4"><Disparos /></TabsContent>
        <TabsContent value="avaliacoes" className="mt-4"><Avaliacoes /></TabsContent>
        <TabsContent value="espera" className="mt-4"><Espera /></TabsContent>
      </Tabs>
    </>
  );
}
