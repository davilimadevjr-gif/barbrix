# Uma imagem para o site e para o worker do WhatsApp (docker-compose.yml escolhe o comando).
FROM node:22-slim AS build
COPY --from=oven/bun:1.5.0-slim /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app
COPY package.json bun.lock bunfig.toml ./
RUN bun install --frozen-lockfile
COPY . .
# Valores públicos: ficam gravados no JavaScript do navegador. Mudou algum? Refaça o build.
ARG VITE_SUPABASE_URL VITE_SUPABASE_PUBLISHABLE_KEY VITE_APP_URL VITE_GOOGLE_MAPS_BROWSER_KEY VITE_STRIPE_PUBLISHABLE_KEY
RUN test -n "$VITE_SUPABASE_URL" && test -n "$VITE_SUPABASE_PUBLISHABLE_KEY" && test -n "$VITE_APP_URL" \
    || { echo "Preencha as variáveis VITE_ no .env antes do build."; exit 1; }
RUN bun run build && bun build src/worker/whatsapp.ts --target=node --outfile=worker.mjs

FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/.output ./.output
COPY --from=build /app/worker.mjs /app/scripts/criar-adm.mjs ./
COPY --from=build /app/node_modules/baileys-core/dist/wasm ./wasm
RUN mkdir -m 700 /sessoes && chown node:node /sessoes
USER node
CMD ["node", ".output/server/index.mjs"]
