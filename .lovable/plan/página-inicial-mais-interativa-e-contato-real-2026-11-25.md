# Página inicial mais interativa e contato real

## Contato
- WhatsApp comercial: (85) 99968-3515. Vale para os botões "Falar no WhatsApp" da página inicial, do plano Sob medida e da tela de Assinatura.
- E-mail: davilimadevjr@gmail.com, no rodapé e numa nova parte "Fale com a gente".
- Sai o contato provisório "(85) 99999-0000 / contato@operah.com.br".

## Interatividade
1. **Abertura com movimento:** o título entra em etapas e uma palavra se alterna (barbearias, salões, clínicas, estúdios...). O notebook e o celular flutuam de leve e acompanham o mouse no computador.
2. **Agenda de demonstração ao vivo:** uma mini agenda falsa em que novos horários aparecem sozinhos e a linha vermelha do "agora" anda. Também traz um botão "Simular agendamento".
3. **Escolha seu segmento:** fichas clicáveis (Barbearia, Salão, Estética, Pet, Clínica...). Ao tocar, mudam o texto e o exemplo de serviços.
4. **Números que contam ao aparecer:** por exemplo "24h de agendamento online", "-40% de faltas com lembretes" e "1 link para tudo", como frases de benefício e sem números inventados sobre clientes.
5. **Diferenciais em abas:** Agenda, Página pública, Loja, Atendente IA e Financeiro, cada aba com uma pequena prévia ilustrada.
6. **Conversa animada do Atendente IA:** as mensagens aparecem como no WhatsApp, com o cliente agendando sozinho.
7. **Planos com seletor:** Mensal × Pro com destaque animado ao passar o mouse.
8. **Depoimentos em carrossel** que passa sozinho e pode ser arrastado.
9. **Animações ao rolar:** cada parte surge suavemente. Quem desativou animações no celular ou no computador vê tudo parado.
10. **Botão flutuante de WhatsApp** no celular e chamada final "Fale com a gente" com WhatsApp e e-mail.

Tudo funciona no celular, no tablet e no computador, nas cores atuais.

## Detalhes técnicos
- Atualizar `WHATSAPP_COMERCIAL` para `5585999683515` em `src/lib/assinatura.ts` e o rodapé em `src/routes/index.tsx`.
- Animações em CSS e `IntersectionObserver`, sem bibliotecas pesadas, com `prefers-reduced-motion`. Componentes em `src/components/home/`.
- Salvar o contato comercial na memória do projeto.
- Conferir no navegador em 394 e 1440 px.
