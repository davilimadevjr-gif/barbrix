# Melhorar a tela "Horário reservado!"

Somente visual e atalhos para o cliente; nenhuma regra de agenda ou banco muda.

## O que muda
1. **Topo de comemoração**: ícone com leve animação, título e um "cartão-ingresso" com data grande (dia/mês), dia da semana, horário e contagem ("hoje", "amanhã", "em 3 dias").
2. **Resumo mais limpo**: serviço com duração, profissional com foto, produto (se houver) e total destacado; status "Pendente de confirmação" ou "Confirmado".
3. **Ações principais em botões grandes**:
   - Adicionar à agenda (Google Agenda e arquivo para iPhone/Outlook).
   - Como chegar (Google Maps / Waze), quando o estabelecimento tiver localização.
   - Falar com o estabelecimento no WhatsApp.
4. **Link de cancelar/remarcar**: esconder o link enorme. Mostrar só "Gerenciar meu horário" (abre o link), "Copiar link" e "Enviar no meu WhatsApp", com o prazo em uma linha curta.
5. **Aniversário**: manter o campo, em cartão menor e opcional.
6. **Rodapé**: "Novo agendamento" e "Ver loja/planos" (quando ativos).
7. **Celular primeiro**: botões empilhados no celular, em grade a partir de tablet; sem textos cortados.

## Detalhes técnicos
- Arquivo: `src/routes/b.$slug.index.tsx` (extrair `ConfirmacaoAgendamento` para `src/components/confirmacao-agendamento.tsx`).
- Calendário: link Google Calendar + `.ics` gerado no navegador com início/fim do agendamento no fuso da barbearia.
- Rotas reutilizam os links de localização já existentes no catálogo público.
- Verificação no navegador em 394 e 1440px após um agendamento de teste.
