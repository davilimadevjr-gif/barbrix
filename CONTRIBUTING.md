# Contribuindo com o Marrqá

Leia primeiro o `README.md` e o `AGENTS.md` (regras técnicas permanentes).

## Fluxo
1. Não faça force push, rebase ou squash de commits já enviados para `main`.
2. Crie uma branch `feat/...`, `fix/...` ou `chore/...` e abra um PR para `main`.
3. Commits no padrão Conventional Commits, em português: `feat: adiciona foto do cliente`, `fix: corrige horário no fuso`, `docs: ...`, `chore: ...`, `refactor: ...`.

## Antes do PR
```bash
bun install
bun run typecheck
bun run test
bun run lint
```
Rode também o teste de aceite da área alterada (`bun scripts/teste-<area>.ts`). Eles exigem a chave de serviço do Supabase no `.env`.

## Regras
- Textos de interface em PT-BR.
- Toda regra de agenda, preço, limite ou permissão fica no banco (funções SQL/RLS), nunca só no front.
- Nunca confie em `barbearia_id` vindo do navegador em funções públicas.
- Mudanças no banco: nova migração incremental em `drizzle/migrations` (sem apagar dados/colunas). Não edite `drizzle/schema.ts` nem `drizzle/migrations/meta/`.
- Não edite arquivos gerados: `src/integrations/supabase/types.ts`, `src/routeTree.gen.ts`, `supabase/config.toml`.
- Segredos só no `.env` do servidor; nunca com prefixo `VITE_`.

## Banco de dados
- Banco novo: aplique `supabase/migrations/*.sql` (estrutura inicial) e depois `bunx drizzle-kit migrate` (usa `DATABASE_URL`).
- Depois de criar uma migração em `drizzle/migrations`, aplique com `bunx drizzle-kit migrate`.
