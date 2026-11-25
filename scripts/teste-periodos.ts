// Preços do plano único: bun scripts/teste-periodos.ts
import { PERIODOS, economia, isPeriodo, periodoDoLookup, porMes } from "../src/lib/periodos";
import { planoDoPreco } from "../src/lib/assinatura.server";
let f = 0;
const ok = (n: string, c: boolean) => { if (!c) f++; console.log(`${c ? "OK   " : "FALHA"} ${n}`); };
ok("Mensal R$ 50", PERIODOS.mensal.total === 50 && porMes(PERIODOS.mensal) === 50);
ok("Bimestral R$ 90 (R$ 45/mês, 10% off)", PERIODOS.bimestral.total === 90 && porMes(PERIODOS.bimestral) === 45 && economia(PERIODOS.bimestral) === 10);
ok("Anual R$ 480 (R$ 40/mês, 20% off)", PERIODOS.anual.total === 480 && porMes(PERIODOS.anual) === 40 && economia(PERIODOS.anual) === 120);
ok("Período inválido recusado", !isPeriodo("pro") && !isPeriodo("trimestral"));
ok("Preço antigo conta como mensal", periodoDoLookup("barbrix_pro_brl") === "mensal");
ok("Qualquer preço libera o plano completo", planoDoPreco("barbrix_mensal_brl") === "pro" && planoDoPreco("operah_anual_brl") === "pro");
if (f) process.exit(1);
