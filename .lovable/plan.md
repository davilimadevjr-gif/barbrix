# Agendamento mais fluido na página do cliente

## O que muda
Depois de cada escolha, a tela desliza sozinha e suavemente para o próximo passo:

1. Escolheu o profissional -> desliza para "Escolha o serviço".
2. Escolheu o serviço -> desliza para "Escolha o dia e o horário" (ou para o combo de produtos, se houver, e o cliente pode pular).
3. Escolheu o dia -> desliza até os horários livres do dia.
4. Escolheu o horário -> desliza para o Resumo, com o campo "Seu nome" em destaque para terminar.

Detalhes:
- Desliza só para frente; se o cliente voltar e trocar algo, a tela leva de novo ao passo seguinte.
- Pequena pausa (cerca de 0,3 s) para o cliente ver a seleção marcada antes de deslizar.
- O passo ativo ganha um leve destaque ao chegar.
- Quem prefere menos movimento no celular (ajuste de acessibilidade) recebe o salto sem animação.
- Nada muda nas regras de agendamento, preços ou horários.

## Detalhes técnicos
- `src/routes/b.$slug.index.tsx`: refs nas seções (serviço, combo, dia/horário, lista de horários, resumo) e helper `irPara(ref)` com `setTimeout` + `scrollIntoView({ behavior: smooth|auto conforme prefers-reduced-motion, block: "start" })`, com `scroll-mt` para não ficar sob o cabeçalho fixo.
- Chamado nos onClick de profissional, serviço, dia e horário; no horário, foca o input `ag-nome` com `preventScroll`.
- Validar com Playwright em 394px seguindo o fluxo completo.
