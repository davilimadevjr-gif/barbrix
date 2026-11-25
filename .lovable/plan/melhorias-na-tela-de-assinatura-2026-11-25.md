# Melhorias na tela de Assinatura

Só visual e organização. Preços, limites, cobrança e regras de acesso não mudam.

## Problemas atuais
- Enquanto carrega, aparece "R$ 0,00", um selo "…" e textos de "teste" que não valem para você.
- Os planos só aparecem depois de clicar em "Assinar um plano", então quem ainda não pagou não vê as opções.
- Não fica claro o estado da conta (ativa, pagamento pendente, modo leitura) nem o que fazer em seguida.
- A área de Faturas fica vazia e ocupa espaço sem ajudar.

## O que muda
1. **Carregamento certo:** blocos cinza animados no lugar de "R$ 0,00" e "…".
2. **Faixa de situação no topo**, com cor e próximo passo:
   - Ativa: "Próxima cobrança em DD/MM: R$ X".
   - Pagamento pendente: dias de carência restantes e botão "Atualizar cartão".
   - Cancelamento agendado: "Acesso até DD/MM" e botão "Manter assinatura".
   - Sem assinatura ou em modo leitura: "Falta só o pagamento" e os planos já abertos logo abaixo.
3. **Cartão do plano atual** com nome, preço, data da próxima cobrança, barra de uso de profissionais ("3 de 5") com aviso perto do limite e sugestão do Pro, e a lista de recursos.
4. **Planos sempre visíveis** em cartões lado a lado (Mensal, Pro em destaque como "Mais completo", Sob medida no WhatsApp), com "Plano atual" marcado. Sem assinatura, o botão abre o pagamento direto.
5. **Tabela "Compare os planos"**, que abre e fecha: profissionais, loja, relatórios, comissões, várias unidades, cota do Atendente IA.
6. **Faturas melhores:** selo colorido (Paga, Em aberto), valor e botão de baixar. Sem faturas, uma mensagem curta e menor.
7. **Perguntas frequentes**, que abrem e fecham: como cancelar, o que acontece com os dados, troca de plano, formas de pagamento.
8. **Cancelar com mais cuidado:** o botão vai para um canto discreto e a confirmação mostra o que você perde e a data de fim.
9. **Telas de vários tamanhos:** no celular, tudo em uma coluna, planos empilhados e botões largos; no computador, plano e faturas lado a lado e os planos em 3 colunas.

## Detalhes técnicos
- Alterações só em `src/routes/painel.assinatura.tsx`, com componentes pequenos no mesmo arquivo ou em `src/components/assinatura/`.
- Usa os dados e funções que já existem (`obterAssinatura`, `iniciarCheckout`, `abrirPortal`, `alterarAssinatura`). Banco e servidor não mudam.
- Teste no navegador em 394 px e 1440 px com a sua conta.
