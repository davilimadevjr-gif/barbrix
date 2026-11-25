# Validade e renovação das assinaturas de clientes

## Como funciona hoje
- Cada plano tem uma **duração em dias**, definida pelo dono em Gerenciar (padrão: 30).
- O site só leva o cliente ao WhatsApp. Ainda não há venda registrada nesse momento.
- Depois de combinar e receber o pagamento, o dono vai em Assinaturas e usa **Vender assinatura**. O sistema calcula sozinho o vencimento: data de início mais a duração do plano. O preço e a validade ficam gravados nessa venda.
- Depois do vencimento, o sistema não deixa usar mais os serviços do plano. O painel mostra quantas assinaturas vencem nos próximos 7 dias.
- Não existe **renovação**: para continuar, o dono precisa registrar uma nova venda manualmente. O cliente também não recebe nenhum aviso de vencimento.

## O que proponho
1. **Botão "Renovar"** na assinatura: cria a nova venda começando no dia seguinte ao vencimento atual, sem perder dias. Se já tiver vencido, começa hoje.
2. **Lista "Vencendo"** no painel, com vencidas e a vencer em 7 dias, além de um botão de WhatsApp com a mensagem de renovação pronta.
3. **Aviso automático ao cliente** pelo WhatsApp 3 dias antes de vencer e no dia do vencimento. Ele só funciona com o WhatsApp conectado e o modelo de mensagem aprovado pela Meta.
4. **Aviso ao dono** no sino quando uma assinatura vencer.
5. Opcional, para depois: **pagamento online recorrente**. O cliente paga no site, a assinatura é renovada sozinha a cada período e é suspensa se o pagamento falhar. Isso exige que cada estabelecimento tenha sua própria conta de recebimento.

## Detalhes técnicos
- `renovar_clube_venda(venda_id)`: função no banco, só para o dono. Calcula o início com o fuso do estabelecimento, recebe o preço do plano e grava o vínculo com a venda anterior (coluna nova `renovacao_de`, opcional).
- Avisos: o cron atual chama os candidatos com `validade - 3` e `validade`, usa o modelo `barbrix_mensagem` e grava em `automacao_envios` para evitar envio duplicado.
- Teste novo em `scripts/teste-clube.ts`: renovar antes e depois de vencer, além de bloquear quem não é dono.
