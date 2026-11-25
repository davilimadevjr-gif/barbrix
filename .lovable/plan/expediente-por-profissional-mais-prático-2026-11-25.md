# Expediente por profissional mais prático

Hoje cada dia é um cartão separado, com o formulário "09:00 / 18:00 / +" sempre aberto, sem resumo de horas e sem forma rápida de copiar horários.

## O que muda
1. **Lista compacta de dias** (uma linha por dia, em vez de 7 cartões grandes): nome do dia, chave "Aberto / Folga", os intervalos como etiquetas (09:00–12:00, 14:00–18:00) e total de horas do dia.
2. **Pausa de almoço em um toque:** botão "Adicionar pausa" divide o intervalo (ex.: 09:00–18:00 vira 09:00–12:00 e 13:00–18:00).
3. **Editar sem apagar:** tocar no intervalo abre os campos de início/fim para ajustar; o formulário de novo intervalo só aparece ao tocar em "+ Intervalo".
4. **Copiar horários:**
   - "Copiar para…" em cada dia (escolhe os dias de destino, ex.: segunda a sexta).
   - "Aplicar modelo": Comercial (seg–sex 09–18, almoço 12–13), Comercial + sábado manhã, ou "Igual ao expediente padrão do estabelecimento".
   - "Copiar de outro profissional".
5. **Resumo no topo:** horas semanais do profissional, dias de trabalho e aviso quando ele está sem expediente.
6. **Seleção de profissional** com foto/inicial e rolagem lateral no celular; aviso "sem expediente" em destaque.
7. Celular: tudo em uma coluna com botões grandes; computador: lista ao lado de uma miniatura visual da semana (barras por dia).

## Detalhes técnicos
- Só `src/routes/painel.horarios.tsx` (+ helpers puros em `src/lib/expediente.ts` com testes em `scripts/`: total de horas, divisão por pausa, detecção de sobreposição, cópia).
- Usa as funções já existentes `salvarBarbeiroHorario` / `removerBarbeiroHorario` (editar = remover + salvar). Nenhuma mudança no banco nem nas regras da agenda.
- Validar com Playwright em 394px e 1440px; desfazer alterações de teste.
