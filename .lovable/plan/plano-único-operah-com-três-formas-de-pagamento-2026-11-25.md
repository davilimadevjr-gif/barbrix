# Plano único Operah com três formas de pagamento

Sai a escolha entre Mensal e Pro. Fica **um plano só, com todas as funções**, pago de três jeitos:

| Período | Preço | Equivale a | Economia |
|---|---|---|---|
| Mensal | R$ 50/mês | R$ 50/mês | — |
| Bimestral | R$ 90 a cada 2 meses | R$ 45/mês | 10% (R$ 10) |
| Anual | R$ 480/ano | R$ 40/mês | 20% (R$ 120), selo "Mais vantajoso" |

"Sob medida" continua com o botão de WhatsApp para redes grandes.

## O que muda para você e seus clientes
- **Tela de Assinatura:** seletor Mensal / Bimestral / Anual, preço por mês em destaque, valor cobrado no período e quanto economiza. O Anual já vem marcado.
- **Página inicial:** a parte de planos mostra o mesmo plano único com o seletor e a lista completa de funções.
- **Todas as funções liberadas em qualquer período:** profissionais ilimitados, relatórios, comissões, várias unidades e Atendente IA com a cota maior.
- **Quem já assina:** continua pagando o que paga hoje até trocar, mas ganha todas as funções na hora. Pode mudar de período pelo portal de pagamento.
- Regras de acesso seguem iguais: paga antes de entrar, 5 dias de carência, modo leitura se cancelar.

## Observação importante
A cobrança de teste não está configurada neste novo workspace. Preciso reconectá-la para criar os três preços e testar o pagamento. Sem isso, as telas ficam prontas, mas o pagamento não funciona.

## Detalhes técnicos
- Stripe: criar produto "Operah" com preços recorrentes `operah_mensal_brl` (5000, month/1), `operah_bimestral_brl` (9000, month/2), `operah_anual_brl` (48000, year/1). Manter os preços antigos ativos para assinantes atuais.
- `assinatura.server.ts`: `PRECOS` passa a ter os três períodos; checkout recebe `periodo` validado no servidor; `planoDoPreco` mapeia todos (novos e antigos) para plano `completo`.
- Migração incremental: linha `completo` em `planos_limites` com tudo liberado (max_barbeiros null, cota IA do Pro); `limites_barbearia`/`plano_vigente` tratam `mensal` e `pro` antigos como `completo`. Sem apagar linhas antigas.
- UI: `painel.assinatura.tsx`, seção de planos em `src/routes/index.tsx`, textos em `src/lib/assinatura.ts`.
- Atualizar `scripts/teste-cobranca.ts`: os três períodos dão acesso completo; assinatura antiga "mensal" libera profissionais ilimitados; checkout recusa período inválido. Atualizar memória de planos.
