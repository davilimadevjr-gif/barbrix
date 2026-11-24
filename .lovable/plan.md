# Melhorias na Loja (e-commerce)

## O que encontrei hoje
- A loja do cliente mostra produtos e um carrinho, mas **"Finalizar pedido" não grava nada**: só aparece "Pedido registrado! Pagamento real na Fase 2". O dono nunca fica sabendo da compra e o estoque não baixa.
- Sem busca, sem categorias, sem página do produto, carrinho some ao recarregar, produto esgotado continua com botão "Adicionar".
- Textos ainda falam de "cadeira" (não segue o tipo de negócio).

## Etapa 1 — Pedido de verdade (prioridade)
- Cliente informa nome e telefone e escolhe "Retirar" ou "Levar no próximo atendimento" (com escolha do agendamento futuro, se houver).
- Pedido salvo no sistema com preço e estoque conferidos no servidor; estoque reservado; limite contra abuso (como no agendamento).
- Tela de confirmação com número do pedido e botão "Falar no WhatsApp".
- Dono recebe aviso no sino e push: "Novo pedido #123 — R$ 85,00".

## Etapa 2 — Gestão de pedidos no painel
- Aba "Pedidos da loja" em Produtos: status Novo → Separado → Pronto para retirar → Entregue / Cancelado (cancelar devolve o estoque).
- Ao marcar "Entregue", entra no Financeiro como venda (já existe a estrutura).
- Mensagem automática no WhatsApp "Seu pedido está pronto" (só com modelo aprovado).

## Etapa 3 — Vitrine mais vendedora
- Busca, categorias e ordenar (mais vendidos, menor preço).
- Página do produto com fotos, descrição completa e "quem usa" (profissional responsável).
- Selos: "Mais vendido", "Esgotado" (botão desativado), "Últimas unidades".
- Carrinho flutuante no celular, guardado ao recarregar.
- Sugestão de produtos no fim do agendamento ("Leve junto").
- Preço promocional (de/por) e destaque na página inicial do estabelecimento.

## Etapa 4 (opcional) — Pagamento online
- Pagar o pedido por cartão/Pix na hora, em vez de pagar na retirada. Depende de você decidir; hoje o pagamento seria no local.

## Detalhes técnicos
- Nova função pública `pedirProdutosPublico` (server function) → função do banco `pedido_publico` (só service_role), que deriva o estabelecimento pelo slug, lê preço/estoque do banco e grava em `pedidos`/`pedido_itens` com `origem='loja'` e `status`; reaproveita triggers de estoque e `registrar_venda_produto`.
- Colunas novas incrementais: `pedidos.status`, `origem`, `cliente_nome/telefone` (telefone canônico), `agendamento_id`; `produtos.categoria`, `preco_promocional`, `fotos text[]`.
- `catalogo_publico` passa a devolver categoria, promoção e flag de esgotado (sem custo).
- Testes: `scripts/teste-loja.ts` (preço vindo do servidor, estoque insuficiente, cancelar devolve estoque, isolamento) + rodar `teste-produtos` e `teste-isolamento`.

Sugestão: aprovar e executar as Etapas 1 e 2 agora; 3 e 4 depois.
