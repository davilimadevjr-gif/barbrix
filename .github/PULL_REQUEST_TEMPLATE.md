## O que muda
<!-- Descreva a mudança e o motivo -->

## Como testar
<!-- Passos, telas, contas -->

## Checklist
- [ ] `bun run typecheck` e `bun run build` passam
- [ ] `bun run lint` sem erros novos
- [ ] `bun run test` passa; teste de aceite da área rodado (`scripts/teste-*.ts`)
- [ ] `scripts/teste-isolamento.ts` rodado se mexeu em RLS/funções do banco
- [ ] Nenhum arquivo gerado editado à mão (`src/integrations/*`, `routeTree.gen.ts`, `drizzle/migrations/meta`)
- [ ] Sem segredos no código; textos em PT-BR
