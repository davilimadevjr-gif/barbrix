import { createFileRoute } from "@tanstack/react-router";
import { PaginaLegal } from "@/components/pagina-legal";

export const Route = createFileRoute("/termos")({
  head: () => ({
    meta: [
      { title: "Termos de Uso — Barbrix" },
      { name: "description", content: "Regras de uso da plataforma Barbrix de agendamento para negócios de beleza e bem-estar." },
      { property: "og:title", content: "Termos de Uso — Barbrix" },
      { property: "og:description", content: "Regras de uso da plataforma Barbrix." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <PaginaLegal titulo="Termos de Uso">
      <p>
        Estes Termos regulam o uso do Barbrix, plataforma de agendamento online, loja e gestão para
        barbearias. Ao criar uma conta ou fazer um agendamento, você concorda com eles.
      </p>
      <h2>1. Quem usa o Barbrix</h2>
      <ul>
        <li><b>Estabelecimento (assinante):</b> cria a conta, cadastra equipe, serviços, produtos e horários.</li>
        <li><b>Cliente final:</b> agenda horários na página pública do estabelecimento, sem precisar de conta.</li>
      </ul>
      <h2>2. Responsabilidades do estabelecimento</h2>
      <ul>
        <li>Manter os dados da conta corretos e a senha em segredo.</li>
        <li>Usar os dados dos clientes apenas para atender, confirmar e lembrar agendamentos.</li>
        <li>Cumprir a LGPD em relação aos dados dos seus clientes, dos quais é a controladora.</li>
        <li>Cumprir preços, horários e serviços anunciados na sua página.</li>
      </ul>
      <h2>3. Uso proibido</h2>
      <ul>
        <li>Agendamentos falsos, em massa ou automatizados.</li>
        <li>Tentar acessar dados de outro estabelecimento ou burlar as proteções da plataforma.</li>
        <li>Enviar conteúdo ilegal, ofensivo ou que viole direitos de terceiros.</li>
      </ul>
      <p>Podemos limitar tentativas de agendamento e suspender contas que violem estes Termos.</p>
      <h2>4. Assinatura e pagamento</h2>
      <p>
        Os planos, valores e o período de teste são informados na tela de Assinatura. Os pagamentos são
        processados pela Stripe. O cancelamento vale ao fim do período já pago.
      </p>
      <h2>5. Disponibilidade</h2>
      <p>
        Trabalhamos para manter o serviço disponível, mas podem ocorrer interrupções para manutenção
        ou por falhas de terceiros. Não garantimos funcionamento ininterrupto.
      </p>
      <h2>6. Responsabilidade</h2>
      <p>
        O Barbrix fornece a ferramenta. O atendimento, os serviços e os produtos são de
        responsabilidade de cada barbearia.
      </p>
      <h2>7. Privacidade</h2>
      <p>O tratamento de dados pessoais está descrito na Política de Privacidade.</p>
      <p>Mapas e rotas usam Google Maps, Waze ou Apple Maps. Ao abrir esses serviços, aplicam-se também os <a href="https://maps.google.com/help/terms_maps/" target="_blank" rel="noopener noreferrer">Termos do Google Maps</a> e os termos do aplicativo escolhido. Rotas, trânsito e tempos de viagem são fornecidos por esses serviços e podem variar.</p>
      <h2>8. Alterações e foro</h2>
      <p>
        Podemos atualizar estes Termos e avisaremos sobre mudanças relevantes. Fica eleito o foro da
        comarca de Fortaleza/CE. [Completar com razão social, CNPJ e contato — revisar com advogado.]
      </p>
    </PaginaLegal>
  ),
});
