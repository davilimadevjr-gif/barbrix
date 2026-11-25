# Verificar a tela "Horário reservado!"

Os registros da página não mostram erros e a verificação de código passou. Falta testar na prática.

## Passos
1. Fazer um agendamento de teste em `/b/exclusive-studio` no celular (394px) e no computador (1440px), com captura de tela da confirmação.
2. Conferir: data/contagem corretas no fuso da loja, foto e nome do profissional, total, botões Google Agenda e arquivo .ics (horário certo), Como chegar/Waze, WhatsApp da loja, Gerenciar/Copiar link, salvar aniversário e "Novo agendamento".
3. Corrigir o que falhar. Pontos já suspeitos:
   - A frase "pagamento no local" é uma suposição: trocar por texto neutro.
   - Arquivo .ics: adicionar o fuso dentro do arquivo para Outlook não mudar o horário.
4. Cancelar o agendamento de teste ao final para não ocupar o horário.
