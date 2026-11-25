# Serviços mais completos

Hoje a tela é uma lista simples (nome, categoria, duração, nº de profissionais, preço). O "Corte Masculino" mostra uma etiqueta de categoria vazia.

## Lote 1 — só visual, sem mexer no banco
1. **Corrigir** a etiqueta vazia (sem categoria = não mostra).
2. **Resumo no topo:** total de serviços, preço médio, duração média e o mais agendado (últimos 30 dias, com base nos agendamentos que já existem).
3. **Busca e filtro por categoria** (chips), agrupando a lista por categoria.
4. **Cartões mais informativos:** duração + limpeza, quem atende (fotos pequenas dos profissionais), quantos agendamentos no mês e faturamento do mês.
5. **Ações rápidas:** "Duplicar" serviço, e escolher quais profissionais atendem direto no formulário (com preço próprio por profissional, que o sistema já suporta).
6. **Celular:** cartões em coluna com preço e ações visíveis; no computador, grade de 2 colunas.

## Lote 2 — precisa adicionar campos no banco (opcional)
- Descrição e foto do serviço, mostradas na página de agendamento do cliente.
- Ocultar serviço sem excluir (ativo/inativo).
- Ordem manual de exibição (arrastar).
- Preço "a partir de" e promoção com prazo.

## Detalhes técnicos
- Lote 1: `src/routes/painel.servicos.tsx` + helpers puros com teste em `scripts/`. Métricas calculadas a partir de `agendamentos` já carregados no painel; vínculo profissional×serviço via `barbeiro_servicos` (já existe).
- Lote 2: migração incremental em `servicos` (descricao, foto, ativo, ordem, preco_a_partir, promoção) e ajuste de `catalogo_publico`/funções de agenda para ignorar inativos.
