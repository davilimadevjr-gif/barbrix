# Marrqá (ex-Barbrix)

SaaS multi-tenant de **agendamento e gestão** para barbearias e outros negócios de serviço (salões, estética, clínicas etc.). Cada estabelecimento tem página pública própria (`/b/:slug`) com agenda, loja e planos, e um painel com agenda, clientes, financeiro, fidelidade, comissões, atendente de IA e WhatsApp.

![TanStack Start](https://img.shields.io/badge/TanStack%20Start-v1-orange) ![React](https://img.shields.io/badge/React-19-blue) ![Tailwind](https://img.shields.io/badge/Tailwind-v4-38bdf8) ![Lovable Cloud](https://img.shields.io/badge/Backend-Lovable%20Cloud%20(Postgres)-3ecf8e) ![Stripe](https://img.shields.io/badge/Pagamentos-Stripe-635bff)

- Produção: https://barbrix.lovable.app
- Preview: https://id-preview--f798ee48-5d6a-4308-8628-7377acd630eb.lovable.app
- Repositório / projeto no Lovable: A confirmar (link do GitHub conectado e do editor)

> O nome técnico ainda é "barbrix/barbearia" em tabelas, rota `/b/`, domínio, modelos do WhatsApp (`barbrix_*`) e produtos Stripe. Isso é intencional (ver `docs/marca-pendencias.md`).

## Índice
1. [Visão geral do produto](#2-visão-geral-do-produto)
2. [Stack e tecnologias](#3-stack-e-tecnologias)
3. [Arquitetura](#4-arquitetura)
4. [Estrutura de pastas](#5-estrutura-de-pastas)
5. [Como rodar localmente](#6-como-rodar-localmente)
6. [Variáveis de ambiente](#7-variáveis-de-ambiente)
7. [Banco de dados e backend](#8-banco-de-dados-e-backend)
8. [Autenticação e autorização](#9-autenticação-e-autorização)
9. [Rotas e funcionalidades](#10-rotas-e-funcionalidades)
10. [Componentes, hooks e utilitários](#11-componentes-hooks-e-utilitários-importantes)
11. [Estado e acesso a dados](#12-gerenciamento-de-estado-e-acesso-a-dados)
12. [Estilização e design system](#13-estilização-e-design-system)
13. [Integrações externas](#14-integrações-externas)
14. [Decisões de arquitetura](#15-decisões-de-arquitetura-o-porquê)
15. [Qualidade, testes e segurança](#16-qualidade-testes-e-segurança)
16. [Deploy e CI/CD](#17-deploy-e-cicd)
17. [Status atual](#18-status-atual)
18. [Dívida técnica e riscos](#19-dívida-técnica-bugs-conhecidos-e-riscos)
19. [Roadmap sugerido](#20-roadmap-sugerido)
20. [Guia de contribuição](#21-guia-de-contribuição)
21. [Primeiros passos](#22-primeiros-passos-para-quem-está-chegando)
22. [FAQ](#23-faq)
23. [Licença](#24-licença)

---

## 2. Visão geral do produto

**Problema:** pequenos negócios de serviço agendam pelo WhatsApp e caderno, perdem horários, não acompanham clientes nem faturamento. O Marrqá junta agenda online, vitrine/loja, CRM, fidelidade, financeiro e atendimento automático no WhatsApp.

**Perfis**
| Perfil | Como existe no código | O que faz |
|---|---|---|
| Dono (assinante) | `barbearias.owner_id` = `auth.uid()`; role `dono` em `user_roles` | Usa todo o `/painel` |
| Profissional (barbeiro) | `barbeiros` (tem `user_id`, ainda sem login próprio) | Aparece na agenda/comissões. Login próprio: **não implementado** |
| Cliente final | Sem conta; identificado pelo WhatsApp canônico | Agenda, compra, vê planos em `/b/:slug`; gerencia pelo link assinado `/agendamento/:token` |
| Super admin | role `admin` em `user_roles` | `/admin`: cria, edita, bloqueia e exclui estabelecimentos e usuários, abre o painel de qualquer cliente e vê o consumo de IA |

**O que faz hoje:** agenda por profissional com motor de disponibilidade no banco, página pública com captcha e limites antiabuso, loja com pedidos e promoções, clientes com métricas/recência/aniversários/fotos, automações e lembretes no WhatsApp, atendente de IA, fidelidade por pontos, cartão presente/pacotes/assinaturas do cliente ("clube"), comissões, despesas e relatórios financeiros, assinatura do SaaS via Stripe, PWA com push.

**Glossário**
| Termo | Significado |
|---|---|
| barbearia | Estabelecimento (tenant). Todo dado de negócio tem `barbearia_id` |
| segmento | Tipo de negócio; muda o vocabulário (`src/lib/segmentos.ts`) |
| barbeiro | Profissional da equipe |
| agendamento | Reserva; status `pendente`, `confirmado`, `concluido` (ocupam horário), `cancelado`, `falta` |
| encaixe | Agendamento fora da grade, criado pelo dono |
| bloqueio / folga | Bloqueio do estabelecimento (data/hora) / ausência de um profissional |
| expediente | `horarios` (loja) e `barbeiro_horarios` (por profissional) |
| passo da grade | Intervalo em minutos entre horários ofertados (`passo_grade`) |
| clube | Cartões presente, pacotes e assinaturas vendidos ao cliente final |
| fidelidade | Pontos por atendimento concluído; resgate gera `fidelidade_resgates` |
| assinatura (SaaS) | Plano do estabelecimento no Marrqá (`assinaturas`, Stripe) |
| handoff | IA passa a conversa para humano |
| modo leitura | Assinatura inativa: painel só lê |
| token | Link HMAC de cancelar/remarcar/aniversário/foto |

## 3. Stack e tecnologias
| Tecnologia | Versão | Uso | Onde |
|---|---|---|---|
| TanStack Start / Router | 1.168 / 1.170 | SSR, rotas por arquivo, server functions | `src/routes`, `*.functions.ts` |
| React | 19 | UI | todo `src` |
| Vite + `@lovable.dev/vite-tanstack-config` | 8 | Build; alvo Cloudflare Workers via nitro | `vite.config.ts` |
| Tailwind CSS | 4 | Estilo, tokens em CSS | `src/styles.css` |
| shadcn/ui + Radix | — | Componentes base | `src/components/ui`, `components.json` |
| TanStack Query | 5 | Cache de dados | `src/lib/tenant.tsx`, rotas |
| react-hook-form + zod | 7 / 3 | Formulários e validação (zod também nas server functions) | `src/lib/*.functions.ts` |
| Recharts | 2 | Gráficos | financeiro, comissões |
| date-fns, react-day-picker | 4 / 9 | Datas e calendário | agenda |
| sonner | 2 | Toasts | global |
| Lovable Cloud (Supabase: Postgres, Auth, Storage) | supabase-js 2 | Banco, auth, arquivos | `src/integrations/supabase` |
| Drizzle Kit | 0.x | Só para aplicar migrações SQL | `drizzle/` |
| Stripe (via conector Lovable) | stripe 22 / stripe-js 9 | Assinatura do SaaS | `src/lib/stripe*.ts`, `assinatura.*` |
| Lovable AI Gateway | 0.1 | Atendente de IA | `src/lib/atendente.server.ts` |
| Baileys (WhatsApp por QR Code) | 7.3.1 | Mensagens, lembretes, automações | `src/worker/`, `src/lib/whatsapp.server.ts` |
| Google Maps (Places + Embed) | — | Localização | `src/lib/localizacao.*`, `components/localizacao-barbearia.tsx` |
| Cloudflare Turnstile | — | Captcha | `components/captcha-invisivel.tsx`, `publico.functions.ts` |
| vite-plugin-pwa + Web Push | 1.3 | App instalável e push | `vite.config.ts`, `push.functions.ts`, `public/push-sw.js` |
| Vitest / Bun | — | Testes | `scripts/` |

Gerenciador: **Bun** (`bun.lock`). Versão de Node: 22 (`.nvmrc` e `engines`).

## 4. Arquitetura

Front e back no mesmo app TanStack Start rodando em Workers. Regras críticas (agenda, preços, limites, permissões) ficam **no banco** (funções SQL + RLS + triggers); o front só espelha.

```mermaid
flowchart LR
  subgraph Navegador
    P[Painel /painel] --- Pub[Página pública /b/slug]
  end
  P -->|supabase-js + RLS| DB[(Postgres Lovable Cloud)]
  P -->|createServerFn + bearer| SF[Server functions]
  Pub -->|createServerFn públicas| SF
  SF -->|service_role / RPC| DB
  SF --> Stripe
  SF --> AI[Lovable AI Gateway]
  SF --> WA[Worker do WhatsApp]
  SF --> GM[Google Places]
  SF --> TS[Turnstile]
  Stripe -->|webhook| API[/api/public/payments/webhook/]
  API --> DB
  DB --- ST[(Storage: midia, clientes-fotos)]
```

Fluxo central — agendamento público:
```mermaid
sequenceDiagram
  Cliente->>/b/slug: escolhe profissional/serviço/dia
  /b/slug->>buscar_horarios_publico: horários livres
  Cliente->>agendarPublico (server fn): dados + captcha
  agendarPublico->>Turnstile: valida
  agendarPublico->>criar_agendamento (DB, service_role): slug, ip hash, segredo
  criar_agendamento-->>agendarPublico: ok + token HMAC
  agendarPublico->>Push: avisa dono
  agendarPublico-->>Cliente: confirmação, link /agendamento/token, foto/aniversário opcionais
```

## 5. Estrutura de pastas
```text
src/
  routes/              # Rotas por arquivo (ponto = segmento de URL). __root.tsx = layout global/head
    api/public/        # Endpoints HTTP externos (webhooks, cron, ICS) — verificam o chamador
  components/
    ui/                # shadcn (não é negócio)
    painel/            # Telas/peças do painel (agenda/, clientes/, clube/, personalizacao/)
    home/, loja/       # Homepage interativa; preço de produto
    *.tsx              # Compartilhados da página pública (confirmação, captcha, mapa, redes, planos...)
  lib/
    *.functions.ts     # createServerFn (chamáveis do navegador)
    *.server.ts        # Só servidor (Stripe, IA, WhatsApp, automações) — bloqueados no bundle do cliente
    tenant.tsx         # TenantProvider: carrega dados do estabelecimento e CRUD
    auth.tsx           # Sessão e barbearia do usuário
    tipos.ts           # Tipos de domínio
    *.ts               # Regras puras testáveis (expediente, fidelidade, periodos, telefone...)
  integrations/        # supabase/* e lovable/* — GERADOS, não editar
  hooks/               # use-mobile
  assets/              # imagens (hero)
  start.ts             # middlewares (erro, CSRF, bearer)
  server.ts            # entrada SSR com página de erro
drizzle/migrations/    # Migrações SQL atuais (0000…0032)
supabase/migrations/   # Migrações iniciais antigas (7 arquivos, histórico)
scripts/               # *.test.ts (vitest, puro) e teste-*.ts (aceite contra o banco)
docs/                  # Auditoria de front-end, pendências de marca
public/                # ícones, manifest, push-sw.js
AGENTS.md              # Regras técnicas permanentes (leia!)
CONTRIBUTING.md        # Fluxo de contribuição e checklist
.github/               # CI (typecheck, testes, lint), templates de PR e issues
.nvmrc, .editorconfig  # Node 22 e padrão de editor
```
Convenções: nomes em português; rotas `painel.x.tsx` → `/painel/x`; `$param` = parâmetro; arquivos de server function terminam em `.functions.ts`.

## 6. Como rodar localmente
```bash
git clone <repo> && cd <repo>
bun install
cp .env.example .env    # preencha (ver §7)
bun run dev             # http://localhost:8080 (A confirmar porta fora do sandbox Lovable)
bun run build           # build de produção
bun run preview
bun run lint
bun run typecheck
bun run test            # testes puros (vitest)
bun scripts/teste-motor-agenda.ts   # testes de aceite (exigem SUPABASE_SERVICE_ROLE_KEY)
```
Problemas comuns
- `Expected 3 parts in JWT`: cliente Supabase criado à mão sem o shim do `apikey` (ver `clientePublico()` em `src/lib/publico.functions.ts`).
- Server function quebra só depois de publicar: código Node-only (o runtime é workerd).
- Mapa não carrega no preview: chave de navegador restrita por domínio (comportamento esperado).
- A chave `SUPABASE_SERVICE_ROLE_KEY` não é obtível fora do Lovable Cloud; testes de aceite rodam no sandbox do Lovable.

## 7. Variáveis de ambiente
Modelo em `.env.example`. Nenhum valor real neste README.

| Nome | Tipo | Obrig. | Uso |
|---|---|---|---|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID` | Pública | Sim | Cliente do navegador (gerado pelo Lovable Cloud) |
| `VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_BROWSER_KEY`, `..._TRACKING_ID` | Pública | Não | Mapa embutido (conector Google Maps) |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Secret | Sim | Server functions e admin (`client.server.ts`) |
| `AGENDA_TOKEN_SECRET` | Secret | Sim | HMAC dos links do cliente |
| `APP_URL` | Secret | Recom. | Base de links enviados |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Secret | Recom. | Captcha público |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_JWK`, `VAPID_SUBJECT` | Secret | Não | Push |
| `LOVABLE_API_KEY` | Secret | Sim (IA/conectores) | Provisionada pelo Lovable |
| `GOOGLE_MAPS_API_KEY` | Secret | Não | Busca Places ao salvar endereço |
| `STRIPE_SANDBOX_API_KEY`, `STRIPE_LIVE_API_KEY` | Secret | Sim (cobrança) | Conector Stripe |
| `PAYMENTS_SANDBOX/LIVE_WEBHOOK_SECRET` | Secret | Sim (cobrança) | Assinatura do webhook |
| `WHATSAPP_WORKER_SECRET` | Secret | Sim (WhatsApp) | Autentica o site no worker (32+ caracteres) |
| `WHATSAPP_WORKER_URL`, `WHATSAPP_WORKER_PORT` | Config | Não | Endereço do worker (padrão 127.0.0.1:3100) |
| `WHATSAPP_SESSOES_DIR` | Config | Não | Pasta com as credenciais das sessões |

Secrets ficam em Lovable → Cloud → Secrets. Nunca use `VITE_` para segredos.

## 8. Banco de dados e backend
Postgres do Lovable Cloud. Todas as tabelas de negócio têm `barbearia_id` e RLS; o acesso do dono passa por `public.owns_barbearia(barbearia_id)`. Tabelas públicas não têm SELECT anônimo: a página pública lê só via `catalogo_publico(slug)`.

| Tabela | Finalidade | RLS |
|---|---|---|
| `barbearias` | Tenant: marca, slug, fuso, regras de agenda, opções (fidelidade, aniversário, foto, cartão presente), segmento, módulos | dono lê/edita a sua |
| `profiles`, `user_roles` | Perfil e roles (`admin`, `dono`) | próprio usuário; roles só leitura |
| `barbeiros`, `barbeiro_horarios`, `barbeiro_servicos` | Equipe, expediente e serviços/preço por profissional | dono |
| `servicos`, `horarios`, `bloqueios`, `folgas` | Catálogo e disponibilidade | dono |
| `agendamentos` | Reservas (`inicio/fim` tstz, `data_hora` legado, comissão snapshot) | dono lê; INSERT direto negado (só funções) |
| `clientes` | CRM (WhatsApp canônico, aniversário, consentimento/opt-out, foto) | dono |
| `produtos`, `pedidos`, `pedido_itens` | Loja e pedidos | dono |
| `despesas`, `painel_prefs` | Financeiro e preferências do painel | dono / usuário |
| `clube_planos`, `clube_plano_servicos`, `clube_vendas`, `clube_usos`, `cartoes_presente`, `cartao_usos` | Clube do cliente | dono |
| `fidelidade_resgates` | Resgates de pontos | só leitura; escrita via `resgatar_fidelidade` |
| `assinaturas`, `planos_limites`, `stripe_eventos` | Cobrança do SaaS | leitura; escrita só service_role |
| `ia_config`, `ia_chamadas`, `ia_uso_mensal`, `conversas`, `mensagens` | Atendente IA | leitura; escrita por funções |
| `whatsapp_config`, `whatsapp_eventos`, `whatsapp_modelos`, `lembretes`, `automacoes`, `automacao_envios` | WhatsApp | leitura do dono; token cifrado |
| `push_inscricoes` | Web Push | dono |
| `tentativas_agendamento` | Antiabuso | sem acesso de cliente |

```mermaid
erDiagram
  barbearias ||--o{ barbeiros : tem
  barbearias ||--o{ servicos : oferece
  barbearias ||--o{ clientes : atende
  barbearias ||--o{ agendamentos : recebe
  barbearias ||--|| assinaturas : paga
  barbeiros ||--o{ agendamentos : atende
  servicos ||--o{ agendamentos : em
  produtos ||--o{ pedido_itens : em
  pedidos ||--o{ pedido_itens : contem
  clube_planos ||--o{ clube_vendas : vendido
  clube_vendas ||--o{ clube_usos : usa
  cartoes_presente ||--o{ cartao_usos : usa
  conversas ||--o{ mensagens : contem
  agendamentos ||--o{ lembretes : gera
```

**Funções SQL principais** (lista completa em `src/integrations/supabase/types.ts` → `Functions`)
- Agenda: `buscar_horarios`, `buscar_horarios_publico`, `criar_agendamento`, `agendar_publico`, `painel_criar/remarcar/cancelar_agendamento`, `cancelar/remarcar_agendamento`, `painel_grade_dia`; restrição de exclusão `agendamentos_sem_sobreposicao`.
- Tokens: `gerar_token_agendamento`, `_verificar_token`, `detalhes_agendamento`, `aniversario_por_token`, `foto_cliente_por_token`.
- Público: `catalogo_publico`, `pedido_publico`, `fidelidade_publica`, `slug_disponivel`.
- Clientes/fidelidade: `clientes_metricas`, `clientes_resumo`, `aniversariantes`, `fidelidade_pontos`, `resgatar_fidelidade`.
- Financeiro: `fin_relatorio`, `produtos_relatorio`, `comissoes_relatorio`, `pagar_comissoes`, `registrar_venda_produto`.
- Planos: `acesso_barbearia`, `limites_barbearia`, `recurso_liberado`, triggers `limitar_barbeiros`, `limitar_comissao`, `limitar_unidades`, `exigir_assinatura_ativa`.
- IA: `ia_*` (service_role, fixam barbearia e telefone).
- Telefone: `telefone_canonico` + triggers em clientes/agendamentos/conversas.

**Storage:** `midia` (logos, banners, fotos de equipe/produtos; leitura por URL assinada longa, upload em `src/lib/upload.ts`) e `clientes-fotos` (privado, 5 MB, só equipe lê via `owns_barbearia`; upload só pelo servidor com token).

**Edge functions:** não se aplica — o projeto usa server functions do TanStack e rotas `/api/public/*`.

**Migrações:** novas migrações vão em `drizzle/migrations` e são aplicadas pelo Lovable (ferramenta de migração). Não edite `drizzle/schema.ts` nem `meta/`. Types: `src/integrations/supabase/types.ts` é regenerado automaticamente; não edite à mão.

## 9. Autenticação e autorização
- Métodos: e-mail/senha (com confirmação de e-mail e senha 8+), Google via broker Lovable (`src/integrations/lovable`), recuperação em `/reset-password` (`src/routes/auth.tsx`).
- Sessão no `localStorage` (supabase-js). Por isso rotas privadas usam `ssr: false` e guarda no cliente (`painel.tsx`, `admin.tsx`): sem sessão → `/auth`; sem barbearia → `/onboarding`; sem assinatura → tela de pagamento.
- Server functions protegidas usam `requireSupabaseAuth`; o bearer é anexado por `attachSupabaseAuth` em `src/start.ts`. CSRF ativo para server functions.
- Autorização real: RLS + `owns_barbearia` + funções `SECURITY DEFINER`; roles em `user_roles` + `has_role`. O front nunca envia `barbearia_id` confiável para operações públicas.
- Cliente final: sem conta; ações por link HMAC (`AGENDA_TOKEN_SECRET`).

## 10. Rotas e funcionalidades
| Caminho | Arquivo | Acesso | Descrição |
|---|---|---|---|
| `/` | `index.tsx` | Público | Homepage interativa, planos |
| `/auth`, `/reset-password` | `auth.tsx`, `reset-password.tsx` | Público | Login/cadastro/recuperação |
| `/termos`, `/privacidade` | | Público | LGPD |
| `/onboarding` | `onboarding.tsx` | Logado | Criar estabelecimento (segmento, módulos) |
| `/b/:slug` (+ `/loja`, `/produto/:id`, `/planos`, `/perfil`) | `b.$slug*.tsx` | Público | Página do estabelecimento: agendar, loja, clube, perfil (fidelidade, foto) |
| `/agendamento/:token` | `agendamento.$token.tsx` | Token | Ver/cancelar/remarcar |
| `/painel` | `painel.index.tsx` | Dono | Início/resumo |
| `/painel/agenda`, `/horarios` | | Dono | Agenda Dia/Semana, drag-and-drop, folgas; expediente |
| `/painel/clientes` | | Dono | Lista, aniversariantes, automações, fidelidade |
| `/painel/servicos`, `/produtos`, `/equipe` | | Dono | Cadastros |
| `/painel/financeiro`, `/comissoes` | | Dono | Relatórios, despesas, estatísticas |
| `/painel/clube/*` | | Dono | Presente, pacotes, assinaturas, fidelidade |
| `/painel/atendente`, `/conversas` | | Dono | IA, conexão WhatsApp, inbox |
| `/painel/personalizacao`, `/assinatura` | | Dono | Marca/página; plano Marrqá |
| `/admin` | `admin.tsx` | role admin | Todos os estabelecimentos |
| `/api/public/payments/webhook` | | Stripe (assinatura) | Atualiza `assinaturas` |
| `/api/public/ics/:token` | | Token | Arquivo de calendário |

Fluxos principais: agendamento público (§4); assinatura (cadastro → onboarding → checkout Stripe embutido → webhook → `assinaturas` → painel liberado); WhatsApp (webhook grava `whatsapp_eventos` → `processarTurno` IA → `ia_*` → resposta); loja (carrinho local `carrinho-loja.ts` → `pedido_publico` valida preço/estoque → push → painel de pedidos).

## 11. Componentes, hooks e utilitários importantes
| Item | Arquivo | Propósito |
|---|---|---|
| `TenantProvider` / `useTenant()` / `useTermos()` | `src/lib/tenant.tsx` | Dados e CRUD do estabelecimento; vocabulário do segmento |
| `useAuth` | `src/lib/auth.tsx` | Usuário e barbearia |
| `FormDialog`, `ConfirmDialog` | `components/painel/form-dialog.tsx` | Diálogos com proteção a duplo envio |
| `AgendaVisual` | `components/painel/agenda/agenda-visual.tsx` | Grade da agenda |
| `Notificacoes` | `components/painel/notificacoes.tsx` | Sino |
| `ConfirmacaoAgendamento` | `components/confirmacao-agendamento.tsx` | Pós-agendamento |
| `enviarFoto` | `src/lib/upload.ts` | Upload para `midia` |
| `telefoneCanonico` | `src/lib/telefone.ts` | Espelho da função SQL |
| `agoraNoFuso` etc. | `src/lib/tipos.ts` | Datas no fuso da loja |
| `PERIODOS` | `src/lib/periodos.ts` | Preços do plano (fonte única) |
| `TEXTOS_WA` | `src/lib/whatsapp-textos.ts` | Textos automáticos do WhatsApp |

Exemplo:
```tsx
const { barbearia, clientes, salvarCliente } = useTenant();
await salvarCliente({ nome: "Ana", whatsapp: "85999990000", visitas: 0, ultimo_corte: "—", gasto_total: 0 });
```

## 12. Gerenciamento de estado e acesso a dados
- TanStack Query; chaves sempre incluem `barbearia.id`. O `TenantProvider` carrega as coleções principais de uma vez e expõe `upsert`/`remover` genéricos.
- Relatórios/consultas: `useQuery` chamando `supabase.rpc(...)` direto do componente (RLS como usuário).
- Ações públicas ou privilegiadas: `createServerFn` em `src/lib/*.functions.ts`; o admin client é importado **dentro** do handler.
- Nova query: `useQuery({ queryKey: ["x", barbearia.id], queryFn: async () => (await supabase.rpc("x", {...})).data })`. Mutation: chame a função e `queryClient.invalidateQueries`.
- Erros: toasts (`sonner`) com mensagens em PT-BR; server functions devolvem `{ ok:false, erro }` em vez de lançar.
- Estado local de UI (notas da agenda, carrinho, preferências do sino) em `localStorage`.

## 13. Estilização e design system
- Tokens em `src/styles.css` (oklch): off-white/carvão com destaque âmbar `--brand`; cor de destaque por estabelecimento em `barbearias.cor_destaque` na página pública.
- Fontes: Space Grotesk (títulos, `font-display`) e DM Sans, carregadas em `src/routes/__root.tsx`.
- Use classes semânticas (`bg-card`, `text-muted-foreground`, `bg-brand`); não use cores fixas.
- Componentes: `bunx shadcn add <comp>` (config `components.json`).
- Responsivo mobile-first; painel com barra inferior no celular. Modo escuro: variante `.dark` definida; uso ativo A confirmar.

## 14. Integrações externas
| Serviço | Faz | Onde | Configurar | Limitações |
|---|---|---|---|---|
| Stripe | Assinatura do SaaS (Mensal/Bimestral/Anual), portal | `assinatura.functions.ts`, `assinatura.server.ts`, webhook | Conector Stripe + webhook secrets | Ambiente definido pelo host (preview = teste). Pix não suportado para recorrência |
| Lovable AI Gateway | Atendente IA com ferramentas | `atendente.server.ts` | `LOVABLE_API_KEY` | Cota mensal por plano |
| WhatsApp (QR Code) | Conversas, lembretes, automações | `src/worker/`, `whatsapp.server.ts` | `bun run worker` rodando ao lado do site | Conexão não oficial: risco de bloqueio do número |
| Google Maps | Place ID ao salvar, mapa embutido, rotas | `localizacao.functions.ts` | Conector/chaves | Mapa não abre no preview |
| Turnstile | Captcha | `publico.functions.ts` | Chaves | — |
| Web Push | Avisos ao dono | `push.functions.ts` | VAPID | Depende do navegador |
| E-mail de auth | Confirmação/recuperação | Lovable Cloud Auth | Domínio de e-mail A confirmar | — |

## 15. Decisões de arquitetura (o "porquê")
Regras detalhadas em `AGENTS.md`. Resumo:
- Regras de agenda, preço e limites no banco → uma fonte de verdade, segura contra concorrência e chamadas diretas à API.
- `barbearia_id` derivado no servidor (slug/token/sessão) → isolamento entre tenants.
- Links HMAC em vez de conta para clientes → menos atrito, sem consulta por telefone.
- Segredo do token só em env → vazamento do banco não forja links.
- `data_hora` texto mantido por trigger → migração sem downtime (remoção A confirmar).
- Plano único com períodos em `periodos.ts` → preços em um lugar.
- IA nunca escolhe tenant/cliente → funções `ia_*` fixam ambos.
- Telefone canônico → Meta pode remover o 9º dígito.
- Nomes técnicos "barbearia" mantidos após virar multi-segmento → evitar migração destrutiva.

## 16. Qualidade, testes e segurança
- Testes puros (vitest): `scripts/*.test.ts` — `bunx vitest run scripts`.
- Aceite contra o banco (bun): `scripts/teste-*.ts` (agenda, isolamento, cobrança, IA, WhatsApp, fidelidade, clientes, financeiro, loja, clube, aniversários, foto, períodos, telefone). Criam e apagam dados temporários. Exigem service role.
- Sem testes de UI/E2E. CI em `.github/workflows/ci.yml` (typecheck + testes; lint informativo).
- Lint: ESLint 9 + Prettier.
- Segurança observada:
  - `.env` está versionado (só chaves publicáveis; não há `.env` no `.gitignore`). Recomenda-se ignorar.
  - Endpoints `/api/public/*` verificam assinatura/token/segredo no handler.
  - Fotos de mídia (`midia`) usam URL assinada de 10 anos (`src/lib/upload.ts`) — na prática públicas para quem tiver o link.
  - Server functions públicas (agendar, pedido, foto) dependem de captcha/limites/token; revisar limites periodicamente.
  - Rode a varredura de segurança do Lovable antes de cada lançamento; resultado atual A confirmar.

## 17. Deploy e CI/CD

Tudo roda numa VPS com Docker, a partir do `docker-compose.yml`:

| Serviço | Função |
|---|---|
| `db` | PostgreSQL 17. Não é exposto na internet |
| `auth`, `rest`, `storage` | Login, API e arquivos em volta do Postgres (peças abertas do Supabase) |
| `migrar` | Aplica as migrations novas e termina; o site só sobe se der certo |
| `site`, `whatsapp` | O app e o worker do WhatsApp |
| `caddy` | Única porta para a internet (80 e 443), com HTTPS automático |
| `backup` | Cópia diária do banco e dos arquivos |

### Primeira vez

1. Aponte o domínio para o IP da VPS e libere as portas 80 e 443. Para testar antes da troca, use um subdomínio provisório.
2. Clone o repositório na VPS e crie o `.env` com senhas e chaves geradas:

   ```bash
   docker run --rm -v "$PWD":/app -w /app node:22-slim node docker/criar-env.mjs https://app.seudominio.com.br
   ```

3. Preencha no `.env` o que falta (OpenAI, SMTP, Google, Stripe, segredos antigos). Valores com JSON ou `$` vão entre aspas simples. Sem SMTP, cadastro por e-mail e redefinição de senha não funcionam.
4. Suba. O mesmo comando atualiza, depois de um `git pull`:

   ```bash
   docker compose up -d --build
   ```

### Trazer os dados do Lovable

Faça uma vez, com `publico.json` e `auth-storage.json` em `./dados-lovable` (fora do git) e **enquanto o projeto antigo ainda está no ar**: as imagens são baixadas de lá.

```bash
docker compose run --rm -T importar | docker compose exec -T db psql -U postgres -1 -v ON_ERROR_STOP=1 -qAt
```

A importação das tabelas é tudo ou nada e se recusa a rodar se já houver estabelecimento com dono. Ela apaga as barbearias de demonstração. Só traz as imagens que aparecem em algum cadastro. Se o domínio mudar depois, os links das imagens gravados no banco precisam ser trocados.

### Backup

Fica em `./backups`, um por dia, por 14 dias. **Copie essa pasta para fora da VPS**: se a máquina se perder, o backup vai junto. Ela tem dados pessoais. Guarde também uma cópia do `.env`. As sessões do WhatsApp não entram: depois de uma perda total, leia os QR Codes de novo.

Restaurar substitui os dados atuais. Pare quem usa o banco, restaure e suba de novo:

```bash
docker compose stop site whatsapp rest auth storage backup
docker compose exec -T db pg_restore -U supabase_admin -d postgres --clean --if-exists < backups/ARQUIVO.dump
docker compose run --rm --no-deps -T --user root -v "$PWD/backups:/backups:ro" --entrypoint sh storage -c 'tar -xzf /backups/ARQUIVO.arquivos.tgz -C /var/lib/storage'
docker compose up -d
```

### Cuidados

- `docker compose down -v` **apaga o banco, os arquivos e as conexões do WhatsApp**. Para parar, use `docker compose down`.
- Não troque `POSTGRES_PASSWORD` nem `JWT_SECRET` depois de criar o banco.
- As variáveis `VITE_*` entram no build: mudou alguma, refaça com `--build`.
- Rode só uma cópia do `whatsapp`.
- Não há CI configurado.

## 18. Status atual
- Funcionando (código + testes de aceite): agenda, página pública, loja, clientes, fidelidade, clube, comissões, financeiro, cobrança (sandbox), IA (simulador), WhatsApp (simulado), PWA/push, foto de cliente.
- Parcial / não validado em produção: envio real WhatsApp (depende da Meta), mapa publicado, checkout Stripe no workspace atual (conexão Stripe pendente), Google Maps no novo workspace.
- Não implementado: login de profissional, pagamento online da loja e das assinaturas do cliente, avisos automáticos de vencimento do clube (ver `roadmap.md`).
- Depoimentos e "4.9 de 320 estabelecimentos" da homepage são **exemplos**.

## 19. Dívida técnica, bugs conhecidos e riscos
**Alta**
- `src/components/painel/agenda/agenda-visual.tsx` (~1000 linhas) e `painel.agenda.tsx` (~700) concentram muita lógica.
- `TenantProvider` carrega 10 tabelas inteiras sem paginação (`src/lib/tenant.tsx`) — cresce mal com muitos clientes/agendamentos.
- Sem E2E: regressões de UI só são pegas manualmente.
**Média**
- Dois diretórios de migração (`supabase/migrations` legado + `drizzle/migrations`).
- `data_hora` legado ainda sincronizado.
- Casts `as never`/`as any` pontuais (`assinatura.functions.ts`, `stripe.server.ts`, formulários).
- Guardas de rota via `useEffect` em vez de `beforeLoad`; poucos loaders (ver `docs/FRONTEND_AUDIT.md`).
**Baixa**
- Nome antigo (Barbrix) em domínio, modelos e Stripe.
- `README` de rotas em `src/routes/README.md` possivelmente desatualizado (A confirmar).

## 20. Roadmap sugerido
- Curto: conectar Stripe e Google Maps no workspace, validar WhatsApp real, CI com lint + vitest, ignorar `.env`.
- Médio: login do profissional com permissões no banco, paginação dos dados do tenant, dividir a agenda em módulos, testes E2E (Playwright) do agendamento e checkout.
- Longo: pagamento online (loja e clube), domínio próprio e renomeação técnica, multi-unidades, recursos/salas no motor de agenda.

## 21. Guia de contribuição
- Branch `main` sincronizada com o Lovable; use branches de feature e PR. Commits descritivos em português (padrão atual, sem convenção formal).
- **Não edite** arquivos gerados: `src/integrations/supabase/*` (client, types, middlewares), `src/integrations/lovable/*`, `src/routeTree.gen.ts`, `supabase/config.toml`, `drizzle/schema.ts`, `drizzle/migrations/meta/*`.
- Mudança de schema = nova migração incremental (nunca apagar dados/colunas).
- Leia `AGENTS.md` e rode o teste de aceite da área tocada.
- Checklist de PR: typecheck/build ok, lint, testes da área, `teste-isolamento.ts` se mexeu em RLS, textos em PT-BR, sem segredo no código.

## 22. Primeiros passos para quem está chegando
1. Pedir acesso: projeto Lovable (workspace), repositório GitHub, conta Stripe, app Meta/WABA, Google Cloud (Maps), Cloudflare Turnstile.
2. Ler `AGENTS.md`, `src/lib/tenant.tsx`, `src/lib/publico.functions.ts`, `drizzle/migrations/0002*` e `0003*` (motor da agenda).
3. Rodar o app, criar conta, fazer onboarding e um agendamento em `/b/<slug>`.
4. Rodar `bunx vitest run scripts` e `bun scripts/teste-isolamento.ts` (no sandbox Lovable).
5. Testar: agenda (criar/arrastar), loja (pedido), checkout em modo teste, simulador do Atendente IA.

## 23. FAQ
- **Onde está a regra de disponibilidade?** Em funções SQL (`buscar_horarios*`), nunca no front.
- **Posso usar `supabaseAdmin` num componente?** Não. Só dentro do handler de server function, após verificar o chamador.
- **Por que a rota é `/b/` se não é só barbearia?** Herança do nome original; renomear quebraria links.
- **Como mudo preços do plano?** `src/lib/periodos.ts` (os preços Stripe são criados sob demanda por `lookup_key`).
- **Como mudo um texto automático do WhatsApp?** `src/lib/whatsapp-textos.ts`.
- **Como crio o primeiro adm (`/admin`)?** Na VPS: `docker compose exec site node criar-adm.mjs`. Ele pede e-mail e senha. Os próximos você promove na aba Usuários.
- **Preview e produção usam bancos diferentes?** Não, o mesmo.
- **Onde obter a service role key?** Não é acessível no Lovable Cloud; use o sandbox do Lovable para testes de aceite.

## 24. Licença
Código **proprietário — todos os direitos reservados** ao Marrqá (Davi Lima). Não há arquivo `LICENSE`: sem autorização escrita, não é permitido redistribuir, sublicenciar nem usar o código ou a marca em produto comercial. Contribuições continuam sendo do autor, com licença de uso ao projeto. Se um dia for abrir o código, escolher a licença e criar o `LICENSE` é decisão à parte.
