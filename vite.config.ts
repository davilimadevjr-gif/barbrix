import { defineConfig, loadEnv } from "vite";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig(({ mode }) => {
  // Server code reads process.env; load .env files for dev and build without overriding real env vars.
  for (const [k, v] of Object.entries(loadEnv(mode, process.cwd(), ""))) process.env[k] ??= v;

  return {
    server: { host: "::", port: 8080 },
    resolve: {
      alias: { "@": `${process.cwd()}/src` },
      dedupe: ["react", "react-dom", "@tanstack/react-query", "@tanstack/query-core"],
    },
    plugins: [
      tailwindcss(),
      tsConfigPaths({ projects: ["./tsconfig.json"] }),
      tanstackStart({
        // Server entry is src/server.ts (our SSR error wrapper).
        server: { entry: "server" },
        importProtection: {
          behavior: "error",
          client: { files: ["**/server/**"], specifiers: ["server-only"] },
        },
      }),
      // VPS: plain Node server (node .output/server/index.mjs).
      nitro({ preset: "node-server" }),
      viteReact(),
      VitePWA({
        registerType: "autoUpdate",
        injectRegister: null,
        filename: "sw.js",
        outDir: ".output/public",
        devOptions: { enabled: false },
        manifest: {
          name: "Marrqá — Agenda e gestão do seu negócio",
          short_name: "Marrqá",
          description: "Agendamentos, vendas e clientes do seu negócio em um só lugar.",
          start_url: "/painel",
          scope: "/",
          display: "standalone",
          orientation: "portrait",
          background_color: "#000000",
          theme_color: "#000000",
          lang: "pt-BR",
          icons: [
            { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
            {
              src: "/icon-512-maskable.png",
              sizes: "512x512",
              type: "image/png",
              purpose: "maskable",
            },
            { src: "/favicon.png", sizes: "64x64", type: "image/png" },
          ],
        },
        workbox: {
          importScripts: ["/push-sw.js"],
          globPatterns: ["**/*.{js,css,png,svg,ico,woff2}"],
          navigateFallback: null,
          runtimeCaching: [
            {
              urlPattern: ({ request }) => request.mode === "navigate",
              handler: "NetworkFirst",
              options: { cacheName: "paginas", networkTimeoutSeconds: 5 },
            },
          ],
        },
      }),
    ],
  };
});
