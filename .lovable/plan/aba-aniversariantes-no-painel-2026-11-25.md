# Aba "Aniversariantes" no painel

Nova aba dentro de **Clientes** (ao lado de Clientes, Mensagens automáticas e Fidelidade), com atalho no menu e link a partir do cartão do Início.

## O que você vai ver
1. **Resumo no topo**: aniversariantes de hoje, desta semana, deste mês e quantos clientes ainda não informaram a data (com botão para pedir a data pelo WhatsApp).
2. **Lista completa** ordenada pela próxima data: nome, dia/mês, "Hoje / Amanhã / Em 12 dias", idade não (só dia e mês), profissional habitual, pontos de fidelidade, e se o cliente pediu para não receber mensagens.
3. **Filtros**: Hoje, 7 dias, 30 dias, Por mês (jan–dez), Sem data; busca por nome.
4. **Ações rápidas** em cada linha: Parabenizar no WhatsApp (mensagem pronta), Abrir ficha, Agendar.
5. **Visão por mês**: contador por mês para planejar campanhas.
6. **Notificações**:
   - Sino: aviso "X aniversariantes hoje" (já existe) e novo aviso "X aniversários nos próximos 3 dias".
   - Selo com número na aba quando houver aniversariante hoje.
   - Mostra se a mensagem automática de aniversário está ligada, com atalho para configurar.
7. Celular: cartões empilhados; computador: tabela.

## Detalhes técnicos
- Componente `src/components/painel/aba-aniversariantes.tsx`, reutilizando `useAniversariantes` e a função `aniversariantes` do banco para hoje/semana/mês.
- Lista completa e "sem data" a partir dos clientes já carregados na tela (campo aniversário), com próxima data calculada no fuso da loja; sem mudança no banco.
- Aba acessível por `/painel/clientes?aba=aniversariantes`.
- Teste do cálculo de próxima data (inclui 29/02 e virada de ano).
