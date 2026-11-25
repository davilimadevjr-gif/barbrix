# Melhorias no sino de avisos

Hoje o sino junta agendamentos novos, pedidos da loja, pedidos de atendimento humano e cota da IA numa lista simples, com título fixo "Novos agendamentos", sem horário de chegada, sem filtros e com "ok" pequeno para dispensar.

## O que muda
1. **Visual e organização**
   - Título "Avisos" com abas: Todos, Agenda, Loja, Atendimento (cada uma com contador).
   - Cada aviso com ícone e cor do tipo (calendário, sacola, balão, alerta) e "há 5 min / ontem".
   - Agrupado por "Hoje", "Ontem", "Anteriores".
   - Urgentes (cliente pediu atendimento, cota da IA) sempre no topo, em vermelho.
   - Bolinha do sino mostra "9+" quando passar de 9 e pulsa ao chegar aviso novo.
2. **Ações rápidas em cada aviso**
   - Agendamento: tocar abre a Agenda já no dia do horário; botões "Confirmar" e "Ver".
   - Pedido da loja: "Separar" e "Ver pedido"; também pode ser dispensado (hoje não pode).
   - Atendimento humano: "Responder" (abre a conversa) e "Resolvido".
   - "Marcar tudo como lido" vale para todos os tipos, não só agendamentos.
3. **Celular**
   - No celular o sino abre uma gaveta de baixo em tela quase cheia, com botões maiores e deslizar para dispensar.
4. **Preferências**
   - Ligar/desligar som e escolher quais tipos tocam/aparecem (salvo neste aparelho).
   - Botão "Receber avisos no celular" vira um indicador: mostra "Ativado neste aparelho" quando já ativo, e só aparece como botão quando falta ativar.
   - Novo aviso extra de **cancelamento feito pelo cliente** (usa dados que já existem).

## Fora deste lote (precisa mexer no servidor; só se você quiser depois)
- Histórico permanente de avisos lidos (hoje somem ao marcar lido).
- Aviso de assinatura de cliente vencendo.

## Detalhes técnicos
- Principalmente `src/components/painel/notificacoes.tsx`; reaproveita Popover/Sheet, consultas e funções existentes (`marcarLidos`, `ia_painel_conversa`, atualização de status de pedido e `painel_*` da agenda para confirmar). Sem migrações.
- Preferências em localStorage lidas após montar.
- Validar com Playwright em 394px e 1440px na conta do dono.
