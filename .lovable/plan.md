# Lembretes programados por cliente e painel de comissões

## O que já existe hoje (conferido no código)

- **Comissões**: a tela "Comissões" já guarda o percentual de cada profissional, calcula a comissão sozinha quando o atendimento é concluído e pago, mostra "gerado / comissão / a pagar / já pagas", deixa o dono marcar como pago e mostra ao profissional com login próprio apenas os números dele. O período é escolhido só por duas datas (De / Até).
- **Mensagens automáticas**: em Clientes > Mensagens automáticas existem 4 regras gerais (retorno, aniversário, pós-atendimento, reativação) que valem para todos os clientes. Não existe lembrete programado para um cliente específico.
- **Envio**: uma rotina já roda a cada 5 minutos e envia as mensagens pelo WhatsApp da barbearia, usando o modelo de mensagem aprovado pela Meta. Ela respeita quem pediu para não receber (PARAR) e quem não deu consentimento.

Por isso o trabalho é: criar os lembretes por cliente (novo) e completar o painel de comissões (o que falta).

## 1. Lembretes programados por cliente

Onde fica: nova seção "Lembretes programados" dentro de Clientes > Mensagens automáticas, e um botão "Programar lembrete" na ficha de cada cliente.

O que o prestador faz:
- Escolhe o cliente (busca por nome ou WhatsApp).
- Escolhe a frequência: semanal, quinzenal ou mensal.
- Escolhe o dia: dia da semana (semanal e quinzenal) ou dia do mês (mensal; se o mês não tiver o dia, usa o último dia).
- Escolhe o horário (de hora em hora e meia hora, no fuso da barbearia).
- Escreve a mensagem, com os atalhos {nome} e {barbeiro}; vem preenchida com "Está na hora de renovar o corte. Que tal agendar seu próximo horário?".
- Vê uma prévia da mensagem e a data do próximo envio.
- Ativa, pausa, edita ou exclui cada lembrete.

Lista dos lembretes: cliente, frequência, próximo envio, último envio e situação (ativo, pausado, cliente saiu da lista).

Regras de envio:
- O envio acontece em até 5 minutos depois do horário marcado.
- Se o envio atrasar mais de 12 horas (por exemplo, WhatsApp desligado), aquele envio é pulado e o lembrete segue para a próxima data, para não chegar em horário estranho.
- Não envia para quem respondeu PARAR ou não tem consentimento; a lista mostra o motivo.
- Um cliente pode ter no máximo 1 lembrete ativo por barbearia, para não receber mensagens repetidas.
- Só envia se o WhatsApp da barbearia estiver conectado e o modelo "Mensagens automáticas" aprovado; se não estiver, a tela avisa (mesmo aviso que já existe).
- Cada envio aparece no histórico de mensagens que já existe, com o tipo "Lembrete programado".

Formato da mensagem: a Meta exige o modelo aprovado, então o cliente recebe "Olá, João! Uma mensagem da [barbearia] para você: [seu texto] Se não quiser mais receber mensagens como esta, responda PARAR." A prévia na tela mostra exatamente isso.

## 2. Painel de comissões

Na tela "Comissões":
- Atalhos de período: Hoje, Esta semana, Este mês, Mês passado e Personalizado (as duas datas atuais).
- Três números principais sempre visíveis: Faturamento (serviços concluídos e pagos), Comissão e Valor a receber (ainda não pago).
- Gráfico simples de evolução do período (por dia; por semana quando o período passa de 2 meses).
- Para o dono: lista de todos os profissionais com faturamento, comissão, já pago e a receber, percentual editável e "Marcar como pago" com confirmação mostrando o valor e o período.
- Para o dono: aba "Pagamentos" com o histórico de pagamentos feitos (data, profissional, valor, quantidade de atendimentos).
- Para o profissional: "Meus ganhos", com os mesmos números só dele, o percentual dele, a evolução e a lista de atendimentos com situação (a receber / pago em tal data). Ele não vê os colegas nem o botão de pagar.
- Atalho "Meus ganhos" no início do painel do profissional.

O cálculo não muda: comissão sobre o valor do serviço (sem produtos), fotografada quando o atendimento é concluído e pago; mudar o percentual vale só para os próximos atendimentos.

## Ordem de execução

1. Banco: lembretes programados e funções.
2. Rotina de envio e histórico.
3. Tela de lembretes em Clientes.
4. Banco: evolução por dia e histórico de pagamentos de comissão.
5. Tela de Comissões (atalhos, gráfico, pagamentos, "Meus ganhos").
6. Testes e conferência no celular e no computador.

## Detalhes técnicos

Lembretes:
- Nova tabela `lembretes_programados`: `barbearia_id`, `cliente_id`, `frequencia` (semanal | quinzenal | mensal), `dia_semana`, `dia_mes`, `hora` (time), `texto`, `ativo`, `proximo_envio` (timestamptz), `ultimo_envio`, `criado_por`. RLS por dono da barbearia (mesmo padrão das outras tabelas), índice em `(ativo, proximo_envio)` e índice único parcial de 1 lembrete ativo por cliente.
- `proximo_envio` calculado em função do banco no fuso da barbearia (`_proximo_lembrete`), por trigger ao criar/editar/reativar.
- `lembretes_programados_candidatos(_limite)` (só service_role): devolve os vencidos, já filtrando opt-out, consentimento e telefone válido, e avança `proximo_envio` na mesma transação (evita envio duplo entre execuções).
- `processarLembretesProgramados` em `src/lib/automacoes.server.ts`, reaproveitando `Canal`, `montarTexto` e `automacao_envios` com tipo `lembrete_programado`; chamado em `/api/public/whatsapp/cron` (agenda atual de 5 em 5 minutos, sem agenda nova).
- Sem modelo novo na Meta: usa `barbrix_mensagem`, já existente.
- Tela: novo componente em `src/components/painel/clientes/` e botão na ficha em `painel.clientes.tsx`.
- Teste: `scripts/teste-lembretes-programados.ts` (próxima data por frequência, dia 31, fuso, opt-out, pausa, isolamento entre barbearias) e inclusão da tabela em `scripts/teste-isolamento.ts`.

Comissões:
- `comissoes_relatorio` passa a devolver também `serie` (por dia) — mesma regra de permissão atual (profissional preso aos próprios números).
- Nova tabela `comissao_pagamentos` (barbeiro, período, valor, quantidade, quem pagou, quando), gravada por `pagar_comissoes`; leitura só pelo dono e pelo próprio profissional via função.
- `src/routes/painel.comissoes.tsx`: atalhos de período, gráfico (Recharts, já usado no Financeiro), aba Pagamentos, visão "Meus ganhos"; atalho em `painel.index.tsx`.
- Teste: ampliar `scripts/comissao.test.ts` e `scripts/teste-financeiro.ts` (série, pagamento registrado, profissional não vê colegas).
- Regras novas registradas no AGENTS.md e na memória do projeto.

## Ideias opcionais (fora deste plano)

- Lembrete para um grupo de clientes de uma vez.
- Parar o lembrete sozinho quando o cliente já tem horário marcado.
- Comprovante de pagamento de comissão em PDF.
