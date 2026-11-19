// Regras de links das redes sociais. Rodar: bun scripts/teste-redes.ts
import { normalizarLink, normalizarRedes, temRedes } from "../src/lib/redes";
const casos: [string, () => boolean][] = [
  ["@usuario vira Instagram", () => normalizarLink("instagram", "@navalha") === "https://instagram.com/navalha"],
  ["telefone vira wa.me", () => normalizarLink("whatsapp", "(85) 99968-3515") === "https://wa.me/5585999683515"],
  ["domínio ganha https", () => normalizarLink("site", "navalha.com.br") === "https://navalha.com.br"],
  ["recusa javascript:", () => { try { normalizarLink("site", "javascript:alert(1)"); return false; } catch { return true; } }],
  ["sem links não mostra seção", () => temRedes(normalizarRedes({}).redes) === false],
];
let falhas = 0;
for (const [n, f] of casos) { const ok = f(); if (!ok) falhas++; console.log(ok ? "✓" : "✗", n); }
process.exit(falhas ? 1 : 0);
