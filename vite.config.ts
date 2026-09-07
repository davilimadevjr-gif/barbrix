// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  vite: {
    plugins: [
      VitePWA({
        registerType: "autoUpdate",
        injectRegister: null,
        filename: "sw.js",
        outDir: "dist/client",
        devOptions: { enabled: false },
        manifest: {
          name: "Barbrix — Agenda da barbearia",
          short_name: "Barbrix",
          description: "Agendamentos, loja e clientes da sua barbearia.",
          start_url: "/painel",
          scope: "/",
          display: "standalone",
          orientation: "portrait",
          background_color: "#161616",
          theme_color: "#161616",
          lang: "pt-BR",
          icons: [
            { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
            { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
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
  },
});
