<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Regras técnicas
- Loyalty: balance = completed appointments since first activation minus `fidelidade_resgates`, computed only by `fidelidade_pontos`; redemptions go through `resgatar_fidelidade` (locks, checks balance); public pages get only the rule (`fidelidade_publica`) and a customer's balance is sent only to their own WhatsApp ("MEUS PONTOS" → `ia_fidelidade_saldo`); loyalty messages come from `fidelidade_candidatos` + `processarFidelidade`; check `scripts/teste-fidelidade.ts`. Why: one authoritative balance, no phone-based leak.
- Location resolution uses one authenticated bounded Places New search on save; retain only Place ID and user-entered address, with lazy Maps Embed and external navigation links. Why: avoid public paid proxies and permanent storage of Google coordinates.
- Public booking goes only through the `agendarPublico` server function → `agendar_publico` DB function (service_role only); the DB derives barbearia from slug, prices, limits and slot validity. Why: never trust barbearia_id/price from the browser.
- Public pages read data only via `catalogo_publico(slug)`; business tables have no anon/public SELECT policies. Why: tenant isolation and no leakage of commission/owner data.
- "Now" for agenda is computed with `agoraNoFuso(barbearia.fuso)`; `data_hora` stays wall-clock text in the shop's time zone. Why: devices in other zones must see the shop's time.
- `scripts/teste-isolamento.ts` is the tenant-isolation regression check; run it after any RLS change.
- Agenda engine lives in DB functions: `buscar_horarios(_publico)`, `criar_agendamento`, `painel_criar/remarcar/cancelar_agendamento`, `cancelar/remarcar_agendamento`; overlap is enforced by the `agendamentos_sem_sobreposicao` exclusion constraint on `tstzrange(inicio, fim)`. Why: one source of truth for availability, safe under concurrency.
- Cancel/reschedule tokens are HMAC-signed with the `AGENDA_TOKEN_SECRET` server secret, passed to service_role-only DB functions; never store it in the DB. Why: secrets stay in backend env.
- `agendamentos.data_hora` (text) is legacy, kept in sync with `inicio` by trigger until stage B finishes. Why: zero-downtime migration.
- `scripts/teste-motor-agenda.ts` is the agenda acceptance check; run it after any agenda function change.
- Billing: Stripe state lives in `assinaturas` (one row per barbearia, written only by service_role via webhook/`sincronizarAssinatura`, which re-reads the subscription from Stripe so replays are idempotent; processed event ids in `stripe_eventos`). Why: never trust the browser for plan/status.
- Plan limits are enforced in DB triggers (`limitar_barbeiros`, `limitar_comissao`, `limitar_unidades`, `exigir_assinatura_ativa`) reading `planos_limites` via `limites_barbearia`/`acesso_barbearia`; UI only mirrors them. Why: limits must hold even when calling the API directly.
- Stripe environment for checkout/portal is derived server-side from the request host (preview = sandbox, published = live). Why: client cannot pick test mode to unlock live features.
- `scripts/teste-cobranca.ts` is the billing acceptance check; run it after any billing/limits change.
- AI attendant brain is `processarTurno` in `src/lib/atendente.server.ts` (server-only, Responses API with tool calling); every channel (simulator now, WhatsApp later) calls it with a server-derived barbearia_id and phone. Its tools call service_role-only `ia_*` DB functions that pin barbearia and phone; turn limits/quota live in `ia_iniciar_turno`. Why: the model never chooses tenant or customer.
- `scripts/teste-atendente-ia.ts` is the AI attendant acceptance check (real model calls); run it after changing the agent, its prompt or `ia_*` functions.
- WhatsApp is per-barbearia Meta Cloud API (BYO number): `whatsapp_config` (token AES-GCM encrypted with `WHATSAPP_CRYPTO_KEY`, never readable by authenticated), one webhook `/api/public/whatsapp/webhook` (HMAC with `WHATSAPP_APP_SECRET`, GET verify with `WHATSAPP_VERIFY_TOKEN`) routing tenant by `phone_number_id`; events land in `whatsapp_eventos` (unique `chave`) before processing; `/api/public/whatsapp/cron` (every 5 min) retries pending events, sends reminders and applies retention. Why: durable, idempotent, tenant-isolated inbox.
- `scripts/teste-whatsapp.ts` is the WhatsApp acceptance check (mocks Graph API, real AI calls); run it after changing `whatsapp.server.ts` or related DB functions.
- WhatsApp message templates are defined only in `src/lib/whatsapp-modelos.ts` (bump `VERSAO_MODELOS` on any text change); they are created per barbearia WABA via `sincronizarModelos`, status lives in `whatsapp_modelos`, and reminders/retomada send only when the template is APPROVED. Why: templates belong to each shop's WABA and must be approved by Meta.
- Phone identity is the canonical key from `public.telefone_canonico` (mirrored in `src/lib/telefone.ts`, parity checked by `scripts/teste-telefone.ts`); triggers canonicalize clientes/agendamentos/conversas, and WhatsApp replies go to `conversas.wa_id` (original Meta id). Why: Meta may drop the 9th digit, one person must be one customer.
- Customer automations (retorno/aniversário/pós-atendimento/reativação): eligibility lives in `automacoes_candidatos` (opt-out, consent, window, interval), sending in `src/lib/automacoes.server.ts` through a provider-neutral `Canal` (WhatsApp uses template `barbrix_mensagem`); history in `automacao_envios`. Why: channel can change without touching rules.
- Customer recency/metrics come from DB functions `clientes_metricas` and `clientes_resumo` (only `concluido` counts as a visit). `scripts/teste-clientes.ts` is the acceptance check. Why: aggregations stay in the DB.
- Financial reports come from `fin_relatorio` (owner sees all; a barbeiro linked via `barbeiros.user_id` is pinned to own numbers; gated by `recurso_liberado(...,'relatorios')`). Shop sales = product in agendamento + `pedidos`/`pedido_itens`. Per-user layout prefs in `painel_prefs`. `scripts/teste-financeiro.ts` is the acceptance check. Why: aggregation and permissions stay in the DB.
- Financial dashboard charts use existing report aggregates; presentation helpers align equal-length comparison days and group recorded expenses without introducing business queries. Why: charts stay consistent with authorized reports and require no schema changes.
- Product sales: `registrar_venda_produto` + stock triggers; profit from `produtos_relatorio` with sale-time price/cost snapshots; check `scripts/teste-produtos.ts`. Why: stable profit, no negative stock.
- Commissions: trigger `agendamentos_comissao` snapshots rate/value on concluded+paid appointments; `comissoes_relatorio`/`pagar_comissoes`. Why: history keeps old rates.
- Segment vocabulary only in `src/lib/segmentos.ts` (`barbearias.segmento`); tables keep old names. Why: shared core.
