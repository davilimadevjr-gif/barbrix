# Barbershop Connect

PRD — Sistema de Agendamento Multi-Tenant para Barbearias

Fase 1 — Front-end (Lovable)

1. Visão Geral

Plataforma SaaS de agendamento para barbearias, no modelo multi-tenant: uma única aplicação atende várias barbearias, cada uma com seu próprio espaço isolado (marca, equipe, serviços, produtos, clientes e agenda), pagando uma assinatura mensal para usar o sistema.

Objetivo da Fase 1: construir todo o front-end no Lovable — visual, telas, fluxos e componentes — usando dados mockados (mock data / estado local), deixando a estrutura pronta para, na Fase 2, ser conectada ao Supabase (banco de dados multi-tenant) e ao Stripe (cobrança das assinaturas) via Cursor.

Diferencial central: não é só "agenda online". É uma plataforma onde o barbeiro também vende produtos (pomada, óleo de barba, máquina, etc.) dentro da própria experiência de agendamento do cliente — misturando agenda + vitrine + loja num fluxo só, com uma cara mais moderna, clara e "de marca própria" do que os concorrentes atuais.

2. Personas

Persona Quem é O que precisa Dono/Gestor da barbearia Assinante do SaaS, administra 1+ unidades Configurar barbearia, equipe, serviços, produtos, ver agenda e faturamento Barbeiro/Profissional Membro da equipe Ver própria agenda, horários, comissão de produtos vendidos Cliente final Quem agenda o corte Agendar rápido, sem fricção, ver horários livres, comprar produtos, acompanhar histórico Super Admin (você) Dono do SaaS Visão geral de todas as barbearias assinantes (painel interno, pode ficar esboçado nesta fase)

3. Arquitetura Multi-Tenant (nível de front-end)

Cada barbearia tem uma identidade própria dentro do mesmo sistema, acessada por um slug/subdomínio próprio:

Site institucional do SaaS: seusistema.com (página de vendas do SaaS, para captar barbearias assinantes)

Painel administrativo da barbearia: seusistema.com/painel (login da barbearia)

Página pública de agendamento do cliente: seusistema.com/b/nome-da-barbearia (ou subdomínio nomedabarbearia.seusistema.com, a definir na Fase 2 com Supabase/DNS)

Nesta fase, simular a troca de tenant via rota com slug e um mock de "barbearia atual" carregado no contexto (ex: Context API/estado global), já pensando que depois isso virá de uma consulta ao Supabase pelo slug/domínio.

4. Diferenciais Competitivos (o que torna inovador)

O mercado atual (Trinks, Booksy, GestãoDS, Fresha) é funcional, mas visualmente burocrático e focado só em "marcar horário". Este sistema deve se diferenciar por:

Loja integrada ao agendamento — ao agendar, o cliente vê produtos recomendados (ex.: "vai cortar o cabelo? leve a pomada que o barbeiro usa") direto no fluxo, não em uma aba separada e esquecida.

Vitrine do barbeiro — cada barbeiro tem um mini perfil com foto, especialidade, avaliações e portfólio (fotos de antes/depois), como uma "rede social" mínima dentro do agendamento — hoje isso não existe de forma nativa nos concorrentes.

Fila/status em tempo real (visual) — indicador visual de quão cheia está a agenda do dia (ex.: "hoje está tranquilo" / "quase lotado"), incentivando o cliente a agendar logo.

Combo inteligente — sugestão automática de combo serviço + produto com preço especial.

Identidade visual clara e "premium" — paleta clara, tipografia forte, cartões arredondados, nada do visual denso/corporativo típico de sistema de gestão.

Perfil de fidelidade simples — selos/progresso visual (ex.: "faltam 2 cortes para ganhar 1 grátis") direto na tela do cliente, sem precisar de app separado.

5. Escopo da Fase 1 (o que ENTRA no Lovable)

5.1 Site institucional do SaaS (marketing/vendas do sistema)

Landing page explicando a plataforma para donos de barbearia

Seção de planos (ex.: Plano Mensal R$50 + espaço para outros planos futuros)

CTA "Comece agora" → leva ao cadastro/onboarding

Seção de diferenciais (loja de produtos, vitrine do barbeiro, etc.)

Depoimentos (mock), FAQ, rodapé com contato

5.2 Onboarding da barbearia (cadastro do tenant)

Formulário: nome da barbearia, slug/URL, logo, banner, cores (opcional — tema claro padrão), endereço, WhatsApp

Cadastro de serviços iniciais (nome, duração, preço)

Cadastro de barbeiros/equipe (nome, foto, especialidades)

Cadastro de produtos iniciais (nome, foto, preço, estoque simulado)

Tela de "sucesso" simulando ativação (na Fase 2 isso dispara criação real no Supabase + assinatura Stripe)

5.3 Painel administrativo da barbearia (área logada — mock de login)

Dashboard: resumo do dia (agendamentos, faturamento estimado, produtos vendidos) — dados mockados

Agenda: visão por dia/semana, por barbeiro, com bloqueios de horário

Equipe: gerenciar barbeiros (adicionar, editar, horários de trabalho)

Serviços: CRUD visual de serviços (preço, duração, categoria)

Produtos: CRUD visual de produtos (nome, foto, preço, estoque, comissão do barbeiro)

Clientes: lista de clientes com histórico de agendamentos/compras (mock)

Personalização: upload de logo/banner, escolha de cor de destaque, refletidos ao vivo na página pública

Assinatura/Plano: tela mostrando plano atual e botão "gerenciar assinatura" (ligação real ao Stripe fica para Fase 2)

5.4 Página pública de agendamento (a cara do produto para o cliente final)

Header com logo/banner da barbearia (dados vindos do tenant)

Vitrine dos barbeiros (foto, nome, especialidade, avaliação) — cliente pode escolher "com quem" agendar ou "qualquer disponível"

Seleção de serviço(s) com preço e duração

Sugestão de produto/combo relacionado ao serviço escolhido

Calendário/seleção de horário com indicador visual de disponibilidade ("tranquilo" / "quase cheio")

Resumo do agendamento (serviço + produto opcional + barbeiro + horário + total)

Formulário simples de confirmação (nome, WhatsApp) — sem exigir criar conta complexa

Tela de confirmação com resumo e opção "adicionar ao calendário"

5.5 Loja de produtos (multi-tenant)

Catálogo de produtos da barbearia (grid com foto, nome, preço)

Carrinho simples (pode ser 1 produto ou vários)

Opção "retirar na barbearia" ou "adicionar ao meu próximo agendamento"

Checkout mockado (na Fase 2 conecta a pagamento real — a definir se via Stripe também ou outro meio para o cliente final; o Stripe do dono é para a assinatura do SaaS)

5.6 Perfil/histórico do cliente (simplificado)

Histórico de agendamentos passados

Produtos comprados

Indicador de fidelidade (ex.: barra de progresso "faltam 2 para o corte grátis")

6. Fluxos principais (User Flows)

Fluxo 1 — Cliente agenda um corte: Acessa link da barbearia → vê vitrine de barbeiros → escolhe serviço → sistema sugere produto complementar → escolhe horário disponível → confirma com nome/WhatsApp → recebe confirmação.

Fluxo 2 — Dono cadastra a barbearia (onboarding): Cadastra dados da barbearia → cadastra equipe → cadastra serviços → cadastra produtos → personaliza logo/cores → finaliza e cai no painel administrativo.

Fluxo 3 — Barbeiro/dono gerencia o dia: Login → dashboard mostra resumo do dia → acessa agenda → confirma/cancela/bloqueia horários → acessa produtos vendidos no dia.

7. Diretrizes de Design

Paleta clara como padrão (fundo branco/off-white, cartões com sombra suave, acentos de cor vibrante mas pontuais — ex.: uma cor de destaque configurável por barbearia)

Tipografia moderna, com bastante contraste entre títulos e texto

Cartões arredondados, bastante respiro (espaçamento generoso), nada denso ou "tabela de planilha"

Elementos de loja com visual de e-commerce leve (grid de produtos, fotos grandes), não visual de catálogo genérico

Indicadores visuais (badges, barras de progresso, chips de "disponível agora") para reforçar a sensação de modernidade

Mobile-first: a maior parte dos clientes vai agendar pelo celular

8. Dados (estrutura mockada nesta fase, já pensando no Supabase)

Estruturar os mocks já no formato de futuras tabelas:

barbearias (tenant): id, nome, slug, logo, banner, cor_destaque, endereço, whatsapp, plano

barbeiros: id, barbearia_id, nome, foto, especialidades, horários

servicos: id, barbearia_id, nome, duração, preço

produtos: id, barbearia_id, nome, foto, preço, estoque, comissão_barbeiro

agendamentos: id, barbearia_id, cliente, barbeiro_id, serviço_id, produto_id (opcional), data/hora, status

clientes: id, barbearia_id, nome, whatsapp, histórico

Isso não precisa virar banco real ainda — é só para já nomear os mocks de forma compatível com o que será migrado para o Supabase na Fase 2.

9. Fora do escopo da Fase 1

Conexão real com Supabase (banco de dados)

Autenticação real (login será simulado/mockado)

Integração real com Stripe (assinatura mensal do dono da barbearia)

Pagamento real do cliente final na loja de produtos

Notificações reais por WhatsApp/e-mail

Subdomínio real por barbearia (nesta fase, usar rota com slug)

Painel de Super Admin completo (pode ficar como esboço simples)

10. Próximos passos (Fase 2 — fora do Lovable)

Levar o projeto para o Cursor

Conectar ao Supabase: criar as tabelas reais (multi-tenant com Row Level Security por barbearia_id)

Implementar autenticação real (dono/barbeiro e, se necessário, cliente)

Conectar Stripe para cobrança da assinatura mensal das barbearias (R$50 + outros planos)

Definir e implementar pagamento do cliente final na loja de produtos

Configurar subdomínio/domínio por barbearia

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/f798ee48-5d6a-4308-8628-7377acd630eb).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
