import { createFileRoute } from "@tanstack/react-router";
import { PaginaLegal } from "@/components/pagina-legal";

export const Route = createFileRoute("/privacidade")({
  head: () => ({
    meta: [
      { title: "Política de Privacidade (LGPD) — Barbrix" },
      { name: "description", content: "Como o Barbrix coleta, usa e protege dados pessoais, conforme a LGPD." },
      { property: "og:title", content: "Política de Privacidade — Barbrix" },
      { property: "og:description", content: "Dados coletados, finalidades, operadores e seus direitos na LGPD." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <PaginaLegal titulo="Política de Privacidade (LGPD)">
      <p>
        Esta Política explica como o Barbrix trata dados pessoais, conforme a Lei Geral de Proteção
        de Dados (Lei 13.709/2018).
      </p>
      <h2>1. Papéis</h2>
      <p>O endereço público informado pelo estabelecimento pode ser enviado ao Google Maps para localizar o estabelecimento. O mapa carrega apenas quando solicitado. Ao abri-lo ou seguir uma rota no Google Maps, Waze ou Apple Maps, o serviço escolhido recebe dados de acesso conforme sua própria política. Não coletamos nem armazenamos a localização do cliente para essas rotas. Consulte a <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">Política de Privacidade do Google</a>.</p>
      <ul>
        <li>Cada <b>estabelecimento</b> é a controladora dos dados dos seus clientes.</li>
        <li>O <b>Barbrix</b> é operador desses dados e controlador dos dados das contas dos estabelecimentos.</li>
      </ul>
      <h2>2. Dados coletados</h2>
      <ul>
        <li><b>Clientes:</b> nome, WhatsApp, histórico de agendamentos (serviço, profissional, data, valor) e conversas com o estabelecimento ou com o assistente.</li>
        <li><b>Estabelecimentos:</b> nome e e-mail do responsável, dados do estabelecimento, fotos e logo enviadas, equipe, serviços, produtos e dados de assinatura.</li>
        <li><b>Segurança:</b> um código derivado do endereço IP (não guardamos o IP em si) e o número de tentativas de agendamento, para evitar abuso. Esses registros são usados só para limitar tentativas.</li>
      </ul>
      <h2>3. Para que usamos</h2>
      <ul>
        <li>Registrar, confirmar, lembrar e gerenciar agendamentos.</li>
        <li>Enviar avisos de novo agendamento para o estabelecimento.</li>
        <li>Prevenir fraude e uso abusivo (captcha e limite de tentativas).</li>
        <li>Cobrar a assinatura dos estabelecimentos.</li>
      </ul>
      <p>Bases legais: execução de contrato, legítimo interesse (segurança) e consentimento quando exigido.</p>
      <h2>4. Operadores (com quem compartilhamos)</h2>
      <ul>
        <li><b>Provedor de backend e hospedagem</b> (Lovable Cloud): armazena o banco de dados, contas e arquivos.</li>
        <li><b>Stripe:</b> processamento de pagamentos da assinatura.</li>
        <li><b>Meta / WhatsApp:</b> envio e recebimento de mensagens.</li>
        <li><b>Provedor de inteligência artificial:</b> respostas automáticas e organização de conversas.</li>
        <li><b>Cloudflare:</b> captcha invisível contra robôs na página de agendamento.</li>
      </ul>
      <p>Não vendemos dados pessoais.</p>
      <h2>5. Estatísticas de visitas</h2>
      <p>
        Usamos as estatísticas de visitas da Lovable, que não usam cookies, não guardam nada no seu
        aparelho, não guardam endereços IP e não identificam visitantes. Elas registram as páginas
        visitadas, de onde o visitante veio, país, navegador, sistema operacional, tipo de aparelho,
        tempo na página, velocidade de carregamento, erros e os cliques em botões e links. Isso é
        registrado para todos os visitantes. Dados detalhados ficam guardados por 90 dias e resumos
        diários por um ano. A Lovable coleta esses dados para nós.{" "}
        <a href="https://lovable.dev/privacy" className="underline">A política de privacidade da Lovable</a>{" "}
        explica como ela os trata.
      </p>
      <h2>6. Armazenamento no aparelho</h2>
      <p>
        O painel dos estabelecimentos guarda a sessão de login no navegador para manter você conectado.
        O app instalável guarda arquivos do próprio app para funcionar mais rápido. A página de
        agendamento carrega o captcha da Cloudflare, que pode processar dados técnicos do navegador.
      </p>
      <h2>7. Por quanto tempo</h2>
      <p>
        Dados de agendamento ficam guardados enquanto o estabelecimento mantiver a conta ou pelo prazo
        exigido por lei. Registros de tentativas são usados por uma hora para o limite e podem ser
        apagados depois.
      </p>
      <h2>8. Seus direitos</h2>
      <p>
        Você pode pedir acesso, correção, exclusão, portabilidade e informações sobre o uso dos seus
        dados. Clientes devem falar primeiro com a barbearia; também atendemos pelo contato abaixo.
      </p>
      <h2>9. Segurança</h2>
      <p>
        Cada estabelecimento só acessa os próprios dados. Usamos conexões criptografadas, controle de
        acesso por conta e limites contra abuso.
      </p>
      <h2>10. Contato do encarregado (DPO)</h2>
      <p>[Inserir nome e e-mail do encarregado — revisar com advogado.]</p>
    </PaginaLegal>
  ),
});
