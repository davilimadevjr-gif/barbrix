# Fidelidade dentro de Cartões e Pacotes

## Problema confirmado
O cartão "Programa de fidelidade" em Cartões e Pacotes leva para `/painel/clientes`, que sempre abre na aba "Lista". A pessoa sai do módulo e ainda precisa achar a aba.

## Etapa 1 — Corrigir a navegação (sem banco)
- Nova página **Cartões e Pacotes → Fidelidade** (`/painel/clube/fidelidade`), reaproveitando o componente atual de Fidelidade, com as mesmas abas/visual do módulo.
- O cartão do módulo passa a abrir essa página.
- Em Clientes, a aba Fidelidade continua, abrindo direto por endereço (`?aba=fidelidade`), para links e notificações caírem no lugar certo.

## Etapa 2 — Recompensas e resgates (precisa de banco)
Hoje o ponto só acumula; não há o que trocar. Proposta:
- **Recompensas configuráveis**: "X pontos = recompensa" (serviço grátis, desconto em R$ ou %, produto brinde). Várias faixas.
- **Resgate pelo dono/profissional** na ficha do cliente e na agenda ao concluir atendimento; histórico de resgates; saldo = pontos ganhos − resgatados (calculado no banco).
- **Validade opcional** dos pontos (ex.: 12 meses) e aviso "cliente perto da recompensa".
- **Sugestões por segmento** (o dono pode editar), usando o vocabulário de segmento existente:
  - Barbearia/salão: 10 cortes = 1 corte grátis.
  - Estética/unhas: 8 sessões = 1 sessão ou 20% off.
  - Academia/aulas/estúdios: pontos por presença, recompensa em mensalidade com desconto.
  - Pet/clínicas: 6 banhos = 1 banho; brinde em produto.
  - Oficinas/serviços técnicos: desconto em revisão.

## Etapa 3 — O que o cliente vê
- Página pública: selo "Programa de fidelidade: a cada N atendimentos você ganha X" (só regra, sem saldo).
- Saldo do cliente apenas depois de verificação do WhatsApp (o projeto proíbe expor saldo só pelo telefone).
- Mensagem automática "faltam 2 atendimentos para sua recompensa" e "você ganhou" (requer modelo WhatsApp aprovado).

## Efeito para o negócio
Retorno mais frequente, prioridade de agendamento para clientes fiéis, e métricas em Fidelidade: clientes perto da recompensa, resgates no mês e custo das recompensas no Financeiro.

## Detalhes técnicos
- Etapa 1: nova rota `painel.clube.fidelidade.tsx`, `validateSearch` em `painel.clientes.tsx` para `aba`, ajuste do link em `painel.clube.index.tsx`.
- Etapa 2: migração incremental `fidelidade_recompensas` e `fidelidade_resgates` com `barbearia_id` + RLS; RPC `resgatar_fidelidade` valida saldo no banco; `painel_fidelidade` passa a descontar resgates; teste em `scripts/`.
- Etapa 3: `catalogo_publico` retorna só a regra; nada de saldo público.

Proposta: executar a Etapa 1 agora e as Etapas 2 e 3 após aprovação.
