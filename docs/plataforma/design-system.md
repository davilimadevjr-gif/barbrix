# Padrões de interface

Base: Tailwind v4 e shadcn (`src/components/ui`). Cores e raios são variáveis em `src/styles.css`; não use cor fixa quando houver variável.

| Uso | Padrão |
|---|---|
| Cor do estabelecimento | `brand`, `brand-soft` (definidas por `--brand` no `TenantProvider`) |
| Fundo de página / cartão | `bg-canvas` / `bg-card` com `border-border` |
| Cartão | `rounded-2xl border p-4`; destaque `rounded-3xl p-6 shadow-[var(--shadow-soft)]` |
| Botão do cliente | `rounded-full` |
| Títulos | `font-display`; seção `text-lg font-semibold` |
| Seção da página pública | `components/publico/secao.tsx` |
| Toque | alvos de pelo menos 40px no celular |

Componentes reutilizáveis: `SelecaoServicos`, `LogoBarbearia`, `UploadFoto`, `GaleriaForm`, `LocalizacaoBarbearia`, `IconesRedes`.

Bloco sem dado cadastrado não aparece. Não preencha com texto, foto ou avaliação de exemplo.
