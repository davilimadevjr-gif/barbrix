import { createFileRoute } from "@tanstack/react-router";
import { Gift } from "lucide-react";
import { BotaoMeusPontos, useFidelidadePublica } from "@/components/vitrine-planos";
import { useTenant } from "@/lib/tenant";
import { useEffect, useState } from "react";
import { FotoClientePublica } from "@/components/foto-cliente-publica";
import { lerTokenCliente } from "@/lib/foto-cliente";

export const Route = createFileRoute("/b/$slug/perfil")({
  head: ({ params }) => ({
    meta: [
      { title: `Meu perfil — ${params.slug}` },
      {
        name: "description",
        content: "Histórico de atendimentos, produtos comprados e progresso do seu cartão fidelidade.",
      },
      { property: "og:title", content: "Meu perfil no estabelecimento" },
      { property: "og:description", content: "Histórico de atendimentos, compras e fidelidade." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Perfil,
});

function Perfil() {
  const { barbearia } = useTenant();
  const f = useFidelidadePublica();
  const [token, setToken] = useState<string | null>(null);
  const [lido, setLido] = useState(false);
  useEffect(() => { setToken(lerTokenCliente(barbearia.slug)); setLido(true); }, [barbearia.slug]);
  return <div className="py-8 text-center">
    {lido && <div className="mx-auto mb-8 max-w-md">{token ? <FotoClientePublica token={token} /> : <p className="rounded-2xl border border-dashed border-border p-4 text-sm text-muted-foreground">Agende uma vez por este celular para adicionar sua foto de perfil.</p>}</div>}
    {barbearia.fidelidade_ativa ? <><Gift className="mx-auto h-10 w-10 text-brand" /><h2 className="mt-4 font-display text-xl font-semibold">Fidelidade da {barbearia.nome}</h2><p className="mt-2 text-sm text-muted-foreground">Cada atendimento concluído vale 1 ponto{f ? `; ${f.meta} pontos valem ${f.recompensa}` : ""}.</p><p className="mt-2 text-sm text-muted-foreground">{f?.consulta_whatsapp ? "Por segurança, seu saldo é enviado só para o seu WhatsApp. Toque abaixo e envie a mensagem." : "Consulte seus pontos com a equipe do estabelecimento."}</p><div className="mt-4"><BotaoMeusPontos f={f} /></div></> : <><h2 className="font-display text-xl font-semibold">Meu perfil</h2><p className="mt-2 text-sm text-muted-foreground">Fale com a equipe para consultar seu histórico de atendimentos.</p></>}
  </div>;
}