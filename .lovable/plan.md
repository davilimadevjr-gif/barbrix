# Menu da página do cliente no celular

## Problema
No celular, as abas "Agendar · Loja · Planos · Meu perfil" ficam espremidas em partes iguais e os nomes são cortados ("Agend...", "Meu p...").

## Ajuste
- Cada aba com ícone pequeno em cima e o nome embaixo (Agendar, Loja, Planos, Perfil), cabendo inteiro em telas a partir de 320px.
- "Meu perfil" vira "Perfil" só no celular; no computador continua igual (ícone ao lado do nome, em uma linha).
- Aba ativa continua destacada como hoje.
- Conferir em 320, 360, 394 e 430px e no computador, com 3 e 4 abas.

## Detalhes técnicos
- Só `src/routes/b.$slug.tsx` (nav): remover `truncate`, usar `flex-col` + ícones lucide (CalendarDays, ShoppingBag, Sparkles, UserRound) no mobile e `sm:flex-row` a partir de `sm`; `rounded-2xl` no mobile para caber duas linhas.
