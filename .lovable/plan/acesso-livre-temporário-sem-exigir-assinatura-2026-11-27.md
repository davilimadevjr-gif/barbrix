# Acesso livre temporário (sem exigir assinatura)

## O que muda para você
- Qualquer pessoa cria conta e entra direto no painel, sem ser levada à tela de pagamento.
- Todas as barbearias ficam com o plano completo liberado: agenda, loja, página pública, equipe, comissões, relatórios, Atendente IA.
- Some o aviso "Sua assinatura está inativa / modo leitura", e a página pública volta a aparecer para os clientes.
- A tela de Assinatura continua existindo (quem quiser pode assinar), com um aviso "Acesso liberado gratuitamente por tempo limitado".
- Nenhum dado é apagado, e nada da cobrança é removido: quando quiser voltar a cobrar, basta desligar uma chave.

## Como funciona
Uma chave única no banco, "acesso livre", ligada agora. Enquanto ela estiver ligada, o sistema trata toda barbearia como assinante ativa. Desligando, tudo volta às regras atuais de pagamento.

## Detalhes técnicos
- Migração: tabela `configuracao_sistema` (linha única, `acesso_livre boolean default true`), só service_role escreve; leitura via função.
- `acesso_barbearia` retorna `liberado` e `limites_barbearia` retorna os limites do plano completo quando `acesso_livre` estiver ligado; assim os triggers (`exigir_assinatura_ativa`, `limitar_barbeiros`, `limitar_comissao`, `limitar_unidades`), `catalogo_publico`, `agendar_publico` e `ia_iniciar_turno` passam a liberar sem alteração individual.
- `situacao_assinatura` passa a incluir `acesso_livre: true`; `painel.tsx` não redireciona para a assinatura quando liberado; `aviso-assinatura.tsx` some; `painel.assinatura.tsx` mostra o aviso de período gratuito.
- Rodar `scripts/teste-cobranca.ts` (ajustado para cobrir chave ligada/desligada) e `scripts/teste-isolamento.ts`.
- Registrar a regra no AGENTS.md e atualizar a memória de planos ("acesso livre temporário").
