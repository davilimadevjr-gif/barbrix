# Contribuindo com o Marrqá

Leia primeiro o `README.md` e o `AGENTS.md` (regras técnicas permanentes).

## Fluxo
1. A branch `main` é sincronizada com o Lovable nos dois sentidos. Não faça force push, rebase ou squash de commits já enviados.
2. Crie uma branch `feat/...`, `fix/...` ou `chore/...` e abra um PR para `main`.
3. Commits no padrão Conventional Commits, em português: `feat: adiciona foto do cliente`, `fix: corrige horário no fuso`, `docs: ...`, `chore: ...`, `refactor: ...`.

## Antes do PR
```bash
bun install
bun run typecheck
bun run test
bun run lint
```
Rode também o teste de aceite da área alterada (`bun scripts/teste-<area>.ts`). Eles exigem a chave de serviço do backend e rodam no ambiente do Lovable.

## Regras
- Textos de interface em PT-BR.
- Toda regra de agenda, preço, limite ou permissão fica no banco (funções SQL/RLS), nunca só no front.
- Nunca confie em `barbearia_id` vindo do navegador em funções públicas.
- Mudanças no banco: nova migração incremental em `drizzle/migrations` (sem apagar dados/colunas). Não edite `drizzle/schema.ts` nem `drizzle/migrations/meta/`.
- Não edite arquivos gerados: `src/integrations/supabase/*`, `src/integrations/lovable/*`, `src/routeTree.gen.ts`, `supabase/config.toml`.
- Segredos só como secrets do backend; nunca com prefixo `VITE_`.

## Usando o Lovable junto com edição manual
- Mudanças feitas no Lovable chegam como commits em `main`; faça `git pull` antes de começar.
- Migrações só são aplicadas pelo Lovable: depois de criar uma, peça ao Lovable para aplicá-la.
