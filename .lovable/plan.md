# Carrinho da loja adaptado a cada tamanho de tela

Problema: a barra escura flutua sobre os produtos e esconde preço e botões de quantidade.

## Celular (até 640px)
- Remover a barra flutuante.
- Integrar o carrinho ao menu inferior: o ícone "Loja" ganha uma bolinha com a quantidade de itens.
- Quando há itens, aparece uma faixa fina colada logo acima do menu (mesma cor do fundo, borda superior), com "15 itens · R$ 879,00" e botão "Ver carrinho". Ela fica fixa e não flutua sobre os cartões.
- A lista ganha espaço extra no final para que o último produto nunca fique escondido.
- "Ver carrinho" abre uma gaveta de baixo para cima com itens, quantidades, total e "Finalizar pedido".

## Tablet (640–1024px)
- Sem menu inferior: um botão de carrinho com quantidade fica no cabeçalho da loja, ao lado da busca.
- Toque abre a mesma gaveta, vinda da lateral direita.

## Computador (acima de 1024px)
- Loja em duas colunas: produtos à esquerda e carrinho fixo à direita, rolando junto com a página e sempre visível.
- Carrinho vazio mostra "Seu carrinho está vazio" em vez de sumir.

## Em todas as telas
- Ao adicionar um item, o contador pulsa rapidamente e aparece um aviso curto "Adicionado ao carrinho".
- O formulário de finalizar pedido fica dentro da gaveta ou da coluna, sem precisar rolar até o fim da página.

## Detalhes técnicos
- Usar o `Sheet` existente (bottom no celular e right no tablet) e `useCarrinhoLoja`, que já é compartilhado.
- Bolinha no menu: ler o carrinho em `b.$slug.tsx` depois da hidratação.
- Testar com Playwright em 360, 394, 768, 1024 e 1440px, checando se algum cartão fica coberto.
