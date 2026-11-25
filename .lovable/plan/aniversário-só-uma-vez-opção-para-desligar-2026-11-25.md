# Aniversário só uma vez + opção para desligar

## Como vai funcionar para o cliente
1. **Sai do formulário de agendamento.** O campo de aniversário não aparece mais antes de confirmar.
2. **Pergunta só na confirmação, e só se faltar.** Depois de agendar, o sistema verifica (pelo próprio agendamento, sem expor dados de ninguém) se aquele cliente já tem data salva:
   - Já tem: nada é perguntado.
   - Não tem: aparece o cartão "Ganhe um mimo no seu aniversário".
3. **Lembrança no aparelho.** Ao salvar ou ao tocar em "Agora não", o celular lembra e não pergunta de novo nessa loja (o "Agora não" volta a perguntar só depois de 90 dias).
4. Quem já informou nunca tem a data trocada pela página: continua valendo a regra atual de só gravar quando está vazia.

## Opção para o dono
- Em **Clientes → Aniversariantes**, um botão "Pedir aniversário na página de agendamento" (ligado por padrão).
- Desligado: o cartão some da página pública e o servidor também recusa datas enviadas por ali. A equipe e o WhatsApp continuam podendo cadastrar.

## Detalhes técnicos
- Nova coluna `barbearias.aniversario_publico boolean default true`, exposta em `catalogo_publico`.
- `agendarPublico` passa a devolver `precisa_aniversario` (cliente do agendamento sem data e opção ligada), calculado no servidor a partir do token do agendamento.
- `salvarAniversarioPublico` / `aniversario_por_token` recusam quando a opção está desligada.
- Remove o campo do formulário em `b.$slug.index.tsx`; lembrança via localStorage por slug.
- Testes: `scripts/teste-aniversarios.ts` cobre opção desligada recusando e "já tem data" sem pedir de novo.
