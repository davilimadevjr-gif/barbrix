# Clientes, Mensagens automáticas e Fidelidade — melhorias

Foco no celular (a tabela atual rola para o lado) e em deixar cada aba mais útil. Etapa 1 não muda o banco; Etapa 2 é opcional.

## Etapa 1 — só telas (sem mudar o banco)

### Aba Clientes
- Abas no topo sem rolagem lateral no celular (ícone + nome curto).
- Resumo em cartões maiores e clicáveis: tocar em "Em risco" ou "Inativos" já filtra a lista.
- Chips rápidos de status (Todos, Ativos, Em risco, Inativos, Sem visitas, Aniversariantes do mês).
- Filtros extras (profissional, ordenar, período, CSV) vão para uma gaveta "Filtros" no celular; no computador continuam em linha.
- Lista em cartões no celular (nome, status colorido, última visita, gasto, botões WhatsApp/editar); tabela só no computador.
- Avatar com inicial colorida; selo de aniversário quando faz anos na semana.
- Ficha do cliente reorganizada: cabeçalho com status e botões (WhatsApp, Agendar, Editar), blocos "Resumo", "Preferências", "Mensagens" e linha do tempo das últimas visitas (a partir dos agendamentos já existentes).
- Limites de recência movidos para um botão de configurações discreto.

### Aba Mensagens automáticas
- Cada automação vira um cartão compacto com chave, ícone e resumo em frase ("Envia 30 dias após o último atendimento, das 9h às 20h"); toque em "Editar" abre os campos.
- Aviso do estado do WhatsApp no topo: conectado / modelo aprovado / pendente, com link para Atendente IA.
- Botões para inserir variáveis ({nome}, {dias}, {profissional}) no texto e prévia em balão estilo WhatsApp.
- Botão "Salvar" só ativo quando houver mudança.
- Histórico com filtros (tipo e status), contadores de enviadas/entregues/lidas/falhas, e lista em cartões no celular.

### Aba Fidelidade
- Cabeçalho com chave mais claro e explicação curta de como funciona.
- Cartões: total de pontos, clientes com pontos, média por cliente e top cliente.
- Ranking Top 10 com medalhas e barra de progresso.
- Lista com busca, ordenação (mais pontos / nome) e botão de WhatsApp com mensagem pronta "Você tem X pontos".
- Cartões no celular, tabela no computador.

## Etapa 2 — opcional (muda o que fica guardado)
- Meta de recompensa da fidelidade (ex.: 10 pontos = 1 corte grátis), resgate registrado e saldo descontado.
- Etiquetas e observações por cliente.
- Envio de mensagem de teste para o seu próprio número.

## Detalhes técnicos
- Arquivos: `src/routes/painel.clientes.tsx`, `src/components/painel/clientes/automacoes.tsx`, `fidelidade.tsx`; possível novo `cliente-ficha.tsx`.
- Dados apenas de `clientes_metricas`, `clientes_resumo`, `painel_fidelidade`, `automacoes`, `automacao_envios` e `agendamentos` já existentes (RLS inalterado).
- Validar com Playwright em 394, 768 e 1440px na conta do dono.
