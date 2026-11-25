# Aniversariantes: coletar na área do cliente e mostrar no painel

## Como está hoje
- O aniversário só entra quando o dono digita no cadastro do cliente.
- O painel já usa: filtro "Aniversariantes do mês", bolo na lista e mensagem automática de aniversário.

## 1. Coletar na área do cliente
- **No agendamento**: um campo opcional "Seu aniversário (dia e mês)", sem ano, com a frase "Ganhe um mimo no seu dia". O cliente marca a caixa de aceite (já existe) e o dado vai junto com o agendamento.
- **Na tela de confirmação**: se o cliente pulou o campo, aparece um cartão "Quer receber um presente no seu aniversário?" com dia e mês. Um toque e pronto.
- **No WhatsApp**: o cliente pode enviar "ANIVERSÁRIO 15/03". O número é comprovado pela Meta, então essa forma pode corrigir uma data já salva.
- **Proteção**: pela página pública a data só é gravada quando o cliente ainda não tem aniversário. Assim ninguém sobrescreve o dado de outra pessoa usando o telefone dela. Datas inválidas são recusadas.

## 2. Mostrar no painel
- **Início (dashboard)**: cartão "Aniversariantes" com abas Hoje / Esta semana / Este mês. Mostra nome, dia, último profissional e um botão WhatsApp com mensagem pronta (e o saldo de pontos se a fidelidade estiver ativa).
- **Agenda**: ícone de bolo no cartão do agendamento quando o cliente faz aniversário naquela semana.
- **Sino**: aviso de manhã "Hoje é aniversário de Ana e João".
- **Clientes**: a ficha mostra de onde veio a data (cliente, WhatsApp ou equipe) e o filtro do mês continua.
- **Cobertura**: indicador "X% dos clientes com aniversário" para o dono saber quanto falta coletar.

## Efeito
As mensagens de aniversário (automação e fidelidade) passam a alcançar muito mais clientes sem trabalho manual.

## Detalhes técnicos
- Migração incremental: `clientes.aniversario_origem` ('equipe'|'cliente'|'whatsapp'). Sem ano: grava `2000-MM-DD` (ano bissexto aceita 29/02) e a tela mostra só dia/mês.
- `agendar_publico` ganha `_aniversario` opcional, preenchido só se estiver vazio. Nova função `registrar_aniversario_publico` para o cartão pós-agendamento, com token assinado do agendamento e limite anti-abuso.
- No WhatsApp, a palavra-chave em `tratarMensagem` chama `ia_definir_aniversario` (service_role), que pode sobrescrever a data.
- Dashboard e sino leem uma nova função `aniversariantes(periodo)` restrita ao dono, calculada no fuso do estabelecimento.
- Testes: data só gravada se vazia pela página, WhatsApp sobrescreve, data inválida recusada, isolamento entre estabelecimentos, e "hoje/semana/mês" no fuso.
