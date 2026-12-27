# Novos preços e estratégia do plano mensal

## Resultado esperado

O Marrqá continua com um único plano completo. O que muda é o preço e a forma de apresentar as duas opções de pagamento:

- **Mensal:** R$ 99,90 por mês, sem desconto e com todas as funções.
- **Anual:** R$ 959,00 por ano, com 20% de desconto, cobrado uma única vez.
- **Comparação do anual:** 12 mensalidades custariam R$ 1.198,80; a economia é de R$ 239,80 por ano e o valor equivale a R$ 79,92 por mês.
- **Bimestral:** continua fora de venda, servindo apenas para reconhecer assinantes antigos.
- **Assinantes antigos:** permanecem no preço que já pagavam; nenhuma assinatura ativa será alterada.
- **Acesso gratuito temporário:** permanece como está, sem obrigar ninguém a assinar por enquanto.

## Estratégia comercial

### Mensal como porta de entrada

- Posicionar o mensal para quem quer começar pagando mês a mês, sem contratar um ano inteiro.
- Vender o conjunto completo, não apenas a agenda: agendamento online, WhatsApp e IA, clientes e fidelidade, loja, financeiro e comissões.
- Usar a mensagem principal: **"Todas as funções do Marrqá por R$ 99,90/mês. Cancele quando quiser."**
- Manter o cancelamento transparente: ao cancelar, o acesso continua até o fim do período já pago.
- Não criar desconto, teste grátis ou bônus novo para o mensal.

### Anual como melhor valor

- Manter o anual em destaque com o selo **"20% de desconto"**.
- Mostrar na mesma leitura: **"De R$ 1.198,80 por R$ 959,00 por ano"**, **"equivale a R$ 79,92/mês"** e **"economize R$ 239,80"**.
- Reforçar que o anual tem exatamente as mesmas funções do mensal; a diferença é a economia e a cobrança única.
- Não inventar bônus, escassez ou promessas de retorno financeiro.

## Mudanças nas telas

- Atualizar os cartões de planos para o novo mensal e anual, preservando o anual como opção recomendada.
- Revisar a seção "Por que o plano anual compensa" para exibir os novos valores com duas casas decimais e sem números quebrados.
- Atualizar o aviso da página Assinatura que ainda mostra "Mensal R$ 60 ou anual R$ 576".
- Fazer os textos usarem os valores centrais dos planos, evitando preços antigos escritos manualmente.
- Manter as chamadas de assinatura e o fluxo de criação de conta atuais.

## Detalhes técnicos

- Em `src/lib/periodos.ts`, definir o mensal como `99.90` e o anual como `959`, mantendo `descontoPct: 20` no anual.
- Criar novos identificadores de preço para o Stripe, sem reutilizar nem editar os preços antigos: `operah_mensal_brl_v3` e `operah_anual_brl_v4`.
- Mover os identificadores atuais (`operah_mensal_brl_v2` e `operah_anual_brl_v3`) para a lista de preços antigos reconhecidos.
- Manter o reconhecimento de todos os preços legados e do bimestral.
- O checkout já cria o preço pelo identificador quando ele não existe; os novos valores devem seguir esse fluxo.
- Atualizar a configuração existente do portal de assinaturas para incluir os novos preços nas trocas de plano, sem modificar assinaturas ativas.
- Corrigir a formatação monetária da página de vendas para limitar os valores a duas casas decimais, principalmente o equivalente mensal do anual.
- Não é necessária migração no banco: preços, limites e regras de acesso já são tratados pelo código e pelo Stripe.

## Validação

- Atualizar e executar `scripts/teste-periodos.ts` para conferir:
  - mensal de R$ 99,90;
  - anual de R$ 959,00;
  - equivalente mensal arredondado de R$ 79,92;
  - economia de R$ 239,80;
  - novos identificadores aceitos;
  - preços antigos ainda reconhecidos;
  - bimestral ainda fora de novos checkouts.
- Executar o teste de cobrança do projeto e os testes existentes relacionados aos planos.
- Conferir a página de vendas e a página Assinatura no celular e no computador, verificando preços, desconto, economia e botões.
- Se o Stripe estiver configurado, testar o checkout no ambiente de teste e confirmar os valores de R$ 99,90 e R$ 959,00 sem fazer cobrança real; se não estiver, registrar essa validação como pendente.

## Fora deste plano

- Desligar o acesso gratuito temporário.
- Alterar funções, limites ou regras de cancelamento.
- Criar campanhas, mensagens automáticas de venda ou ofertas promocionais.
- Migrar assinantes antigos para os novos preços.
