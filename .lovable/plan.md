# Novos preços: Mensal R$ 60 e Anual R$ 720 (sem desconto)

## O que muda para o cliente
- Ficam só duas opções: **Mensal R$ 60/mês** e **Anual R$ 720/ano**.
- Cálculo do anual sem desconto: R$ 60 x 12 meses = **R$ 720** (equivale a R$ 60/mês). A vantagem do anual é praticidade: paga uma vez e não se preocupa por 12 meses, com o preço travado no ano.
- O Bimestral sai das telas de assinatura e da página inicial.
- Somem os selos de desconto ("-20%", "Mais vantajoso", "economize"). O anual ganha um selo neutro, tipo "Pague uma vez por ano".

## Deixar claro o que o plano oferece
Nas telas de assinatura e na página inicial, a lista de funções fica agrupada e explicada:
- **Agenda e atendimento:** agenda ilimitada, página de agendamento própria, lembretes, profissionais ilimitados.
- **Vendas:** loja, pedidos e estoque; cartões, pacotes e assinaturas para clientes.
- **Clientes:** cadastro, histórico, fidelidade (pontos e resgates), aniversariantes.
- **Gestão:** financeiro, relatórios, comissões automáticas, várias unidades.
- **WhatsApp e IA:** atendente IA e mensagens automáticas.
- **Suporte:** atendimento por WhatsApp.
- Frase clara: "Mensal e anual têm exatamente as mesmas funções; muda só a forma de pagar."

## Quem já assina
- Assinantes atuais (Mensal R$ 50, Bimestral R$ 90, Anual R$ 480) continuam pagando o que pagam hoje, sem cobrança nova. O preço novo vale para novas assinaturas.

## Detalhes técnicos
- `src/lib/periodos.ts`: mensal total 60 e anual total 720, `descontoPct` 0; remover bimestral da `LISTA_PERIODOS` visível, mantendo o id `bimestral` reconhecido em `periodoDoLookup` para assinantes antigos. Novos lookup keys (`operah_mensal_brl_v2`, `operah_anual_brl_v2`) porque preços no Stripe não podem ser alterados; os keys antigos continuam mapeados.
- `FUNCOES_PLANO` vira grupos (título + itens); `planos-periodos.tsx` renderiza os grupos e remove badges de desconto/economia.
- `painel.assinatura.tsx`: textos "R$ 40 por mês" e FAQ sem bimestral.
- `src/routes/index.tsx`: "R$50" -> "R$60", meta description "A partir de R$60/mês".
- Atualizar `scripts/teste-periodos.ts` (mensal 60, anual 720, economia 0, lookups antigos ainda reconhecidos) e rodar `scripts/teste-cobranca.ts`.
- Atualizar a memória de planos com os novos preços.
