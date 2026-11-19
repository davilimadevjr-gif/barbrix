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
- Public booking goes only through the `agendarPublico` server function → `agendar_publico` DB function (service_role only); the DB derives barbearia from slug, prices, limits and slot validity. Why: never trust barbearia_id/price from the browser.
- Public pages read data only via `catalogo_publico(slug)`; business tables have no anon/public SELECT policies. Why: tenant isolation and no leakage of commission/owner data.
- "Now" for agenda is computed with `agoraNoFuso(barbearia.fuso)`; `data_hora` stays wall-clock text in the shop's time zone. Why: devices in other zones must see the shop's time.
- `scripts/teste-isolamento.ts` is the tenant-isolation regression check; run it after any RLS change.
