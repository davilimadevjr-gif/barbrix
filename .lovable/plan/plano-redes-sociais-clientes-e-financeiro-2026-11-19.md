# Plano: Redes sociais, Clientes e Financeiro

Tudo separado por barbearia (RLS), valores em R$, fuso da barbearia (padrão America/Fortaleza), telas pensadas para celular. Nada existente é apagado; só migrações incrementais.

## Pontos de atenção (o sistema hoje não tem)
1. **Login de barbeiro**: hoje só o dono entra no painel. "Barbeiro vê só os próprios números" exige convidar barbeiros como usuários. Proposta: vincular barbeiro a uma conta (convite por e-mail) com papel "barbeiro".
2. **Pedidos da loja**: não existe tabela de pedidos; o produto só vai junto do agendamento. Proposta: criar pedidos (com itens e status) e contar também os produtos dos agendamentos.
3. **Forma de pagamento**: não é registrada. Proposta: campo no agendamento/pedido, preenchido ao concluir.
4. **Aniversário e falta**: cliente não tem data de nascimento e não existe status "faltou". Proposta: campo aniversário e novo status "falta" (não ocupa horário depois de marcado).

## Bloco 1 — Redes sociais
- Tabela `barbearia_redes` (ou coluna jsonb em `barbearias`), validada no banco (só https, bloqueia javascript:).
- Tela **Personalização**: seção "Redes sociais" com Instagram, Facebook, TikTok, YouTube, WhatsApp, Google Maps, Site e Outro; aceita @usuario; pré-visualização.
- **Página pública e loja**: ícones clicáveis via `catalogo_publico`; seção some se vazia.

## Bloco 2 — Clientes
- Funções no banco: métricas por cliente (última visita concluída, visitas, gasto, ticket, intervalo médio, preferidos, próxima visita, faltas/cancelamentos) e cards do topo (novos x recorrentes, retorno 30/60/90, em risco, valor médio, no-show).
- Limites de recência editáveis (Ativo/Em risco/Inativo) em configuração da barbearia.
- Tela **Clientes**: status, filtros (status, barbeiro, período), busca, ordenação, CSV, ficha completa.
- Automações (Retorno, Aniversário, Pós-atendimento, Reativação): tabelas `automacoes` (config, texto com {nome} {dias} {barbeiro}, janela, intervalo mínimo) e `automacao_envios` (histórico + status); `clientes` ganha opt-out e consentimento (LGPD). "PARAR" no WhatsApp grava opt-out.
- Envio por uma camada neutra de canal (WhatsApp hoje), executada pelo cron existente. Fora da janela de 24 h exige modelo aprovado pela Meta: serão criados 4 novos modelos na WABA (texto editável vai como variável dentro do modelo).

## Bloco 3 — Financeiro
- Novo menu **Financeiro** com abas Visão geral, Barbearia, Loja, Equipe; filtro de período + comparação %.
- Funções de agregação no banco (faturamento, séries diárias, mapa de calor dia x hora, ocupação, ranking, estoque baixo), respeitando papel dono/barbeiro.
- Despesas opcionais: tabela `despesas` para lucro simples.
- Painel personalizável: preferências (cards visíveis e ordem) salvas por usuário.
- Gráficos (linha/barras), KPIs, CSV e estados vazios.
- Relatórios seguem o limite do plano (Pro), como já está em `planos_limites`.

## Telas afetadas
Personalização, página pública/loja, Clientes, Atendente IA (opt-out), novo Financeiro, Equipe (convite de barbeiro), Agenda (forma de pagamento e "falta").

## Ordem de entrega
Bloco 1 → Bloco 2 → Bloco 3, cada um testado antes do próximo. Ao final, lista do que foi feito e do que ficou de fora.
