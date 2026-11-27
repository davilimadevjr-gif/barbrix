# Fotos maiores dos profissionais na página do cliente

## O que muda
Nos cartões "Escolha o profissional", a foto fica bem maior e o cartão ganha um layout centralizado, no estilo de perfil:

- Foto redonda passa de 48px para 80px no celular e 96px no computador, centralizada no topo do cartão.
- Nome e avaliação centralizados abaixo da foto; a especialidade vai para uma linha própria, menor.
- Anel fino em volta da foto; quando o profissional está selecionado, o anel fica na cor da marca.
- Quem não tem foto mostra a inicial no mesmo tamanho grande; "Qualquer disponível" usa o ícone de brilho no mesmo tamanho, para todos os cartões ficarem com a mesma altura.
- Continua 2 por linha no celular e 4 no computador; nada muda nas regras de agendamento.

## Detalhes técnicos
- Só `src/routes/b.$slug.index.tsx` (seção do passo 1): `flex flex-col items-center text-center`, `h-20 w-20 sm:h-24 sm:w-24`, `ring-2 ring-border` / `ring-brand` quando selecionado, `width/height` 96 e `object-cover` para evitar distorção.
- Conferir no navegador em 394px e 1280px.
