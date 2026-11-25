# Loja – Etapa 3

## O que o cliente vai ver
- **Busca** no topo da loja (por nome ou descrição, ignora acentos) e **chips de categoria** para filtrar.
- **Página de cada produto** (`/b/<seu-link>/loja/<produto>`): galeria de fotos, descrição completa, estoque ("Últimas 3", "Esgotado"), botão adicionar ao carrinho e produtos relacionados. Link compartilhável no WhatsApp com foto e preço.
- **Promoção "de/por"**: preço antigo riscado, novo preço e selo "-20%", com contagem "termina em 2 dias". Ao vencer o prazo, volta sozinho ao preço normal.
- **Selo "Mais vendido"**: nos 3 produtos com mais unidades vendidas nos últimos 90 dias (vendas reais da loja e do balcão). Opção de ordenar por "Mais vendidos", "Menor preço", "Promoções".

## O que o dono vai fazer (tela Produtos)
- Campo **Categoria** (escolhe uma existente ou digita nova).
- **Fotos extras** (até 5, além da principal).
- **Promoção**: preço promocional + data de início e fim, com prévia do selo.

## Regras importantes
- O preço cobrado no pedido é calculado no servidor: se a promoção estiver valendo naquele momento, usa o preço promocional; senão, o normal. O navegador não decide o preço.
- Promoção precisa ser menor que o preço normal e ter data de fim depois da de início.
- "Mais vendido" só aparece com pelo menos 1 venda real; números de vendas não são mostrados ao cliente.

## Detalhes técnicos
- Migração incremental em `produtos`: `categoria text default ''`, `fotos text[] default '{}'`, `preco_promocional numeric null`, `promocao_inicio/fim timestamptz null`, com CHECKs.
- `catalogo_publico(slug)` passa a devolver categoria, fotos, preço efetivo, preço original, fim da promoção e flag `mais_vendido` (calculada no banco a partir de `pedido_itens` + vendas em agendamento).
- Função do pedido público passa a usar o preço efetivo no servidor (snapshot de venda mantém-se).
- Nova rota `b.$slug.loja.$produtoId.tsx` com `head()` próprio; busca/categoria/ordem via search params na loja.
- Helpers puros em `src/lib/loja.ts` (preço efetivo, busca sem acento) com testes; `scripts/teste-produtos.ts` ganha casos de promoção vencida/ativa no pedido.
