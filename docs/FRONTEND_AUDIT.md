# Auditoria de Front-end — Marrqá (ex-Barbrix)

Data: 24/11/2026 · Escopo: Fases 1 e 2, somente leitura. Nenhum código foi alterado.
Método: leitura do código-fonte (rg/wc). Sem Lighthouse, axe ou bundle analyzer em produção (ver §7).

---

## FASE 1 — Mapa do front-end

### Rotas
Layout global: `__root` → `QueryClientProvider` → `Outlet` (`src/routes/__root.tsx:137-145`). **Nenhuma rota usa `beforeLoad`, `redirect` de router ou `ensureQueryData`.**

| Tipo | Rotas | Guarda | Loader / dados |
|---|---|---|---|
| Pública | `/`, `/termos`, `/privacidade` | — | sem loader, conteúdo estático |
| Pública | `/auth`, `/reset-password` | — | Auth no cliente (`auth.tsx:49-52`) |
| Pública | `/b/$slug` (+ `/`, `/loja`, `/planos`, `/perfil`) | `notFound` se slug não existe | loader chama `getBarbeariaPublica` → `catalogo_publico` (`b.$slug.tsx:9-14`); disponibilidade via `useQuery` (`b.$slug.index.tsx:79`) |
| Token | `/agendamento/$token` | token HMAC | loader `detalhesPorToken` (`agendamento.$token.tsx:16-17`) |
| Autenticada | `/onboarding` | `useEffect` → `/auth` (`onboarding.tsx:68-76`) | Supabase direto |
| Dono | `/painel/*` (17 seções + `clube/*`) | `useEffect`: sem sessão → `/auth`; sem barbearia → `/onboarding` (`painel.tsx:68-84`); `ssr:false` (`painel.tsx:47`) | `TenantProvider` carrega 10 tabelas (`tenant.tsx:145-178`) |
| Admin | `/admin` | `useEffect` + consulta `user_roles` (`admin.tsx:27-69`) | Supabase direto |
| **Barbeiro** | **não existe** | — | Painel resolve só por `owner_id` (`lib/auth.tsx:28-34`) |
| API | `/api/public/{ics,payments,whatsapp/webhook,whatsapp/cron}` | assinatura/segredo no handler | — |

### Componentes
46 em `ui/` (shadcn), 9 compartilhados, 20 de feature em `components/painel/`.
15 maiores (linhas): types.ts 2474 (gerado) · agenda-visual.tsx 968 · routeTree.gen.ts 831 (gerado) · ui/sidebar.tsx 744 · painel.agenda.tsx 691 · painel.financeiro.tsx 497 · b.$slug.index.tsx 476 · onboarding.tsx 430 · painel.horarios.tsx 415 · whatsapp.server.ts 413 · index.tsx 367 · tenant.tsx 366 · painel.produtos.tsx 354 · atendente.server.ts 342 · painel.assinatura.tsx 340.

### Estado
- **Query:** só `useQuery` (nenhum `useSuspenseQuery`). Chaves incluem id da barbearia (`tenant.tsx:143`, `agenda-painel.ts:13,35`, `painel.financeiro.tsx:110-126`). Exceções: disponibilidade pública por slug (ok), mensagens só por id da conversa (`painel.conversas.tsx:88`), admin global.
- **Context:** `TenantProvider` expõe barbearia + 10 coleções + CRUD num único valor memoizado (`tenant.tsx:45-108, 237-350`) — qualquer mudança re-renderiza todo o painel.
- **localStorage:** plano escolhido `barbrix_plano` (`index.tsx:283`, `painel.assinatura.tsx:149`), dispensa do "instalar app", notas/favoritos da Agenda (UI). Sessão Auth. Nenhum dataset de clientes/agendamentos.
- **URL:** só 2 `validateSearch` manuais, sem zod (`auth.tsx:13-20`, `painel.assinatura.tsx:21-23`). Data/visão/filtros da Agenda e abas ficam em `useState` (192 `useState` em 36 arquivos).
- **Logout:** cancela queries + `queryClient.clear()` (`painel.tsx:90-95`). OK.

### Camada de dados
Sem pasta de services. Chamadas `supabase.from/rpc`: 32 em 8 rotas, 32 em 9 componentes, 31 em 8 arquivos de `lib/`.

### Dependências / legado
Sem ciclo de runtime (router↔routeTree é só de tipo). Sem mocks, sem `@ts-ignore`, sem TODO/FIXME. 1 `console.log` (`api/public/payments/webhook.ts:38`, só tipo de evento). 2 `as any` e 3 `: any` de app (`assinatura.functions.ts:16,30,92`, `stripe.server.ts:78`). Legado intencional: ids antigos de segmento, `data_hora`, blocos antigos em `painel.horarios.tsx:214-249`.

---

## FASE 2 — Auditoria

### 1. Resumo executivo

| Área | Nota |
|---|---|
| Arquitetura | 5 |
| Estado e dados | 5 |
| Formulários | 4 |
| UX de estados | 5 |
| Design system | 7 |
| Mobile | 5 |
| Acessibilidade | 4 |
| Performance | 5 |
| PWA | 5 |
| Segurança front | 7 |
| Qualidade de código | 6 |
| Conversão/analytics | 2 |
| Testes | 4 |
| **Geral** | **5,0** |

**Veredito: Pronto para escalar? Com ressalvas.** Regras críticas estão no banco (bom). O que trava escala são: carregamento de todas as linhas de clientes/agendamentos no navegador, painel sem guarda de rota no router, ausência de papel "barbeiro", ausência de funil medido e cache de navegação do PWA sem exclusão de páginas autenticadas.

### 2. Achados

| ID | Área | Sev. | Evidência | Impacto | Correção | Esf. | Risco |
|---|---|---|---|---|---|---|---|
| A1 | Performance/Dados | **Alta** | `tenant.tsx:155-156` carrega todos `clientes` e `agendamentos` sem `limit/range`; 10 `select("*")` em `tenant.tsx:152-166` | Com centenas de clientes/milhares de agendamentos o painel fica lento no celular; custo de rede cresce sem teto | Agenda por janela de datas (já há `grade`); clientes paginados com busca no banco; selecionar só colunas usadas | M | Médio (muitas telas leem do contexto) |
| A2 | PWA/Segurança | **Alta** | `vite.config.ts:41-50` NetworkFirst para toda navegação no cache `paginas`, sem excluir `/painel`, `/admin`, `/agendamento/*`; logout não limpa Cache Storage | Em aparelho compartilhado, HTML de páginas pode ficar em cache. Painel é `ssr:false` (HTML sem dados), então risco real é baixo, mas `/agendamento/$token` renderiza dados no servidor | Restringir navegação em cache a `/` e `/b/*`; `denylist` para `/agendamento`, `/painel`, `/admin`, `/api`; limpar caches no logout | P | Baixo |
| A3 | Formulários | **Alta** | `form-dialog.tsx:35,46-65` não espera o `onSubmit` nem desabilita o botão; exclusão igual (`:84,95`) | Toques duplos criam serviço/produto/cliente duplicado (ticket de suporte) | `pending` + `await` no FormDialog/Confirmar | P | Baixo |
| A4 | Conversão | **Alta** | Nenhum evento de analytics no código | Impossível saber onde o cliente desiste do agendamento | Plano mínimo de 6 eventos sem dados pessoais (§5 lote 9) | M | Baixo |
| A5 | Arquitetura/Produto | **Alta** | Não há papel barbeiro no painel (`lib/auth.tsx:28-34`); só `fin_relatorio` conhece `barbeiros.user_id` | Barbeiro não tem "minha agenda do dia"; dono compartilha senha (risco e suporte) | Decisão sua (§6) | G | Médio |
| A6 | Mobile | **Alta** | Navegação do painel no topo com rolagem horizontal (`painel.tsx:119-132`); `min-h-screen`/`85vh` sem `dvh` nem safe-area (`painel.tsx:99,109`, `form-dialog.tsx:41`) | Uso com uma mão ruim; modais cortados com teclado aberto no iPhone | Barra inferior com 4 atalhos (Agenda, Clientes, +Agendar, Mais); `dvh` e `env(safe-area-inset-*)` | M | Médio (muda navegação mobile — exceção de responsividade) |
| A7 | Formulários/Mobile | Média | Telefone do agendamento sem `type="tel"`, `autoComplete="tel"` nem máscara (`b.$slug.index.tsx:427-435`); idem onboarding `224-229` e clientes `307` | Teclado/autopreenchimento não ajudam; mais abandono na etapa final | `type=tel autoComplete=tel` + máscara visual usando `telefone.ts` | P | Baixo |
| A8 | Formulários | Média | Uploads sem validação de tipo/tamanho nem compressão (`upload-foto.tsx:30-34`, `lib/upload.ts:6-20`) | Fotos de 8 MB do celular deixam a página pública lenta (LCP) | Validar ≤5 MB e jpeg/png/webp; redimensionar para 1600px webp no cliente | P | Baixo |
| A9 | UX | Média | Onboarding mostra áreas "Arraste…" de logo/banner que não fazem nada (`onboarding.tsx:238-246`) | Dono tenta e acha que está quebrado | Usar `UploadFoto` real ou remover | P | Baixo |
| A10 | UX/i18n | Média | 404 e erro global em inglês (`__root.tsx:17-70`); `<html lang="en">` (`__root.tsx:125`) | Leitor de tela lê em inglês; aparência de produto inacabado | Traduzir e `lang="pt-BR"` | P | Baixo |
| A11 | UX | Média | Página pública: erro sem "tentar novamente" (`b.$slug.tsx:22-30`); painel carrega com texto, não skeleton (`painel.tsx:99-100`) | Cliente em 4G instável desiste | Botão `router.invalidate()`; skeleton do painel | P | Baixo |
| A12 | Arquitetura | Média | Guardas do painel/onboarding/admin em `useEffect`, sem `beforeLoad` (`painel.tsx:68-84`) | "Flash" de conteúdo/loader antes do redirect; segurança real está no RLS (OK) | Layout `_authenticated` com `beforeLoad` | M | Médio |
| A13 | Estado | Média | Sem `useSuspenseQuery`/`ensureQueryData`; filtros/data da Agenda fora da URL | Botão voltar e links compartilháveis não preservam o dia; waterfalls | Search params validados com zod na Agenda/Clientes/Financeiro | M | Baixo |
| A14 | Estado | Média | Contexto único do tenant com 10 coleções + CRUD (`tenant.tsx:45-108`) | Re-render em cascata do painel a cada alteração | Quebrar em queries por feature (lote 5) | G | Médio |
| A15 | Dados | Média | 64 chamadas Supabase diretas em rotas/componentes | Regras de cache/invalidação espalhadas, difícil manter | `features/*/queries.ts` por domínio | G | Médio |
| A16 | Datas | Média | `painel.produtos.tsx:280-281` usa data local do navegador, não `agoraNoFuso`; `b.$slug.index.tsx:46-49` calcula "hoje" no render SSR | Relatório "hoje" errado fora do fuso; possível hydration mismatch na virada do dia | Usar `hojeISO(fuso)`; calcular "hoje" no loader | P | Baixo |
| A17 | Acessibilidade | Média | `Campo` sem `htmlFor` (`form-dialog.tsx:111-115`); labels do agendamento sem associação (`b.$slug.index.tsx:427-435`); botões ícone 36px (`ui/button.tsx:24`) | Leitor de tela não lê o rótulo; alvos de toque < 44px | `useId` + `htmlFor`/`aria-invalid`; `size=icon` 40-44px em mobile | P | Baixo |
| A18 | Design system | Média | Cor do tenant aplicada direto em `--brand` sem checar contraste (`tenant.tsx:353`) | Dono escolhe amarelo claro → botão ilegível na página pública | Calcular texto claro/escuro pela luminância | P | Baixo |
| A19 | Performance | Média | Banner público sem dimensões/prioridade (`b.$slug.tsx:73-77`); hero sem `fetchPriority` (`index.tsx:200-206`); logos sem tamanho (`logo-barbearia.tsx:22`) | CLS e LCP piores na página que converte | `width/height`, `fetchpriority="high"` no banner, `aspect-ratio` | P | Baixo |
| A20 | Performance | Baixa | Recharts carregado estaticamente no Financeiro (`financeiro-dashboard.tsx:2`); nenhum `lazy()` | Pacote do painel maior | `lazy()` no dashboard | P | Baixo |
| A21 | SEO | Média | `/b/$slug` sem descrição por tenant, canonical, og:image ou JSON-LD LocalBusiness (`b.$slug.tsx:15-21`); sem sitemap | Preview do link no WhatsApp genérico; pouca descoberta no Google | head com descrição/banner do tenant + JSON-LD; sitemap dinâmico | M | Baixo |
| A22 | PWA | Média | Sem aviso de nova versão (`autoUpdate`, `pwa.ts:34`), sem página offline; push não é removido no logout (`painel.tsx:90-95`) | Aparelho de ex-funcionário continua recebendo notificações | Remover inscrição no logout; toast "nova versão"; tela offline simples | P | Baixo |
| A23 | PWA | Baixa | `push-sw.js:31-43` abre URL do payload sem validar origem | Payload vem do nosso servidor; risco baixo | Aceitar só caminhos relativos | P | Baixo |
| A24 | Segurança | Baixa | `enviarPushBarbearia` exportada fora de `.server` com import dinâmico de admin (`push.functions.ts:74-80`) | Hipótese a verificar: risco de chegar ao bundle do cliente | Mover para `push.server.ts` | P | Baixo |
| A25 | Formulários | Baixa | Preços como `Number` decimal (`painel.servicos.tsx:121,129`, `painel.produtos.tsx:146`) | Arredondamentos raros em somas | Converter para centavos na borda do formulário | M | Médio (formato de dados) |
| A26 | Tooling | Média | Sem scripts `test`/`typecheck`, `vitest` não declarado, sem CI, `no-unused-vars` desligado (`package.json:6-13`, `eslint.config.js:35-39`) | Regressões só aparecem em produção | Scripts + vitest declarado + regra de unused | P | Baixo |
| A27 | Qualidade | Baixa | Arquivos >400 linhas com várias responsabilidades: `agenda-visual.tsx` 968, `painel.agenda.tsx` 691 | Mudanças na agenda arriscadas | Dividir em grade/cartão/linha-agora/menus | M | Médio |
| A28 | Marca | Baixa | Chave localStorage `barbrix_plano` | Nenhum para usuário; só consistência | Renomear com leitura da chave antiga | P | Baixo |

**OK:** segredos (só chaves públicas no navegador) · links de redes sociais filtram `javascript:` (`lib/redes.ts:26-32`) · logout limpa cache de queries · login sem open redirect (`auth.tsx:13-20`) · chaves de query com id da barbearia · TypeScript strict · ícones importados nominalmente · fontes com `display=swap` e preconnect · permissão de push pedida por botão · tabela de clientes com rolagem horizontal · página pública lê via loader SSR.

### 3. TOP 10 (conversão, retenção, suporte)
1. A4 — medir o funil do agendamento.
2. A7 — telefone com teclado e autopreenchimento certos.
3. A19 + A8 — página pública rápida (banner dimensionado, fotos comprimidas).
4. A3 — fim dos cadastros duplicados.
5. A1 — painel continua rápido com muitos clientes.
6. A6 — navegação inferior no celular.
7. A21 — preview bonito ao compartilhar o link.
8. A9 — onboarding sem áreas falsas.
9. A18 — cor do tenant sempre legível.
10. A5 — acesso próprio do barbeiro.

### 4. "Sem função" e código morto
- Áreas "Arraste…" do onboarding (`onboarding.tsx:238-246`) — divs sem handler.
- `src/components/ui/chart.tsx` — nenhum import encontrado (`rg "ui/chart"`).
- Dependências sem import no `src`: `date-fns`, `@hookform/resolvers` (`rg "from \"date-fns"`, `rg "hookform/resolvers"`). `react-hook-form` só usado por `ui/form.tsx`, que nenhum formulário usa (hipótese a confirmar com knip).
- Itens omitidos na Agenda por falta de dados (recorrência, "agendar para outra pessoa") — não existem botões mortos para eles.
- Não foram encontrados `href="#"`, `onClick={() => {}}` vazios nem textos "em breve". Verificação exaustiva de links para rotas inexistentes: TypeScript do router já acusa paths inválidos em `<Link to>`; navegações por string não tipada não foram checadas.

### 5. Plano em lotes (cada um isolado e reversível)
1. **Segurança/fluxos:** A2, A22 (logout), A23, A24, A3.
2. **Estados e formulários:** A10, A11, A9, A7, A8, A16.
3. **Mobile e acessibilidade:** A17, A6 (barra inferior), `dvh`/safe-area, A18.
4. **Performance /b/:slug e painel:** A19, A20, A1 (agenda por janela + clientes paginados).
5. **Dados/cache/arquitetura:** A12 (`_authenticated` + `beforeLoad`), A13 (URL state), A15/A14 (queries por feature, gradual).
6. **Design system:** revisar arbitrários recorrentes, unificar cartões de ação (produtos/equipe).
7. **PWA:** aviso de nova versão, página offline, manifest com atalhos (Agenda, Novo agendamento).
8. **Limpeza/tooling:** A26, remover deps/arquivos mortos confirmados, A28, A27.
9. **Analytics e SEO:** A4, A21.
10. **Testes/CI:** Playwright para as 5 jornadas + axe; workflow de CI com lint/typecheck/vitest.

Verificação de cada lote: build OK, testes existentes em `scripts/`, Playwright nas telas tocadas (390px e 1280px).

### 6. Decisões que dependem de você
1. **Acesso do barbeiro (A5):** (a) login próprio só com "minha agenda do dia" + números próprios; (b) manter só dono. **Recomendo (a)** — já existe `barbeiros.user_id`.
2. **Navegação inferior no celular (A6):** muda a navegação mobile. **Recomendo sim**, com Agenda, Clientes, + Agendar e Mais.
3. **Analytics (A4):** (a) eventos próprios gravados no nosso banco, sem dados pessoais; (b) ferramenta externa (ex.: PostHog). **Recomendo (a)** por LGPD e custo.
4. **Preços em centavos (A25):** mexe no formato dos dados. **Recomendo adiar** para depois dos lotes 1-4.
5. **Offline:** só aviso "sem conexão" ou agenda do dia somente leitura? **Recomendo só aviso** agora.

### 7. Hipóteses não verificadas / o que preciso
- Lighthouse real de `/b/<slug>` no celular em 4G (LCP/INP/CLS) e tamanho do bundle por rota.
- Se o cache do PWA de fato guardou `/agendamento/*` em algum aparelho (A2).
- Se `enviarPushBarbearia` chega ao bundle do cliente (A24).
- Contraste real das cores escolhidas pelos donos atuais.
- Rodar axe por rota (não executado nesta fase).
- Volume real: maior número de clientes/agendamentos por barbearia hoje (define urgência de A1).
