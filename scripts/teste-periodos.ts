// Preços do plano único: bun scripts/teste-periodos.ts
import { LISTA_PERIODOS, PERIODOS, economia, isPeriodo, periodoDoLookup, porMes } from "../src/lib/periodos";
import { planoDoPreco } from "../src/lib/assinatura.server";
let f = 0;
const ok = (n: string, c: boolean) => { if (!c) f++; console.log(`${c ? "OK   " : "FALHA"} ${n}`); };
ok("Mensal R$ 99,90", PERIODOS.mensal.total === 99.90 && porMes(PERIODOS.mensal) === 99.90);
ok("Anual R$ 959 com 20% de desconto (R$ 79,92/mês e R$ 239,80 de economia)", PERIODOS.anual.total === 959 && PERIODOS.anual.descontoPct === 20 && Math.round(porMes(PERIODOS.anual) * 100) / 100 === 79.92 && Math.abs(economia(PERIODOS.anual) - 239.80) < 0.001);
ok("Novos preços reconhecidos", periodoDoLookup("operah_mensal_brl_v3") === "mensal" && periodoDoLookup("operah_anual_brl_v4") === "anual");
ok("Preços imediatamente anteriores reconhecidos", periodoDoLookup("operah_mensal_brl_v2") === "mensal" && periodoDoLookup("operah_anual_brl_v3") === "anual");
ok("Anual de R$ 720 continua reconhecido", periodoDoLookup("operah_anual_brl_v2") === "anual");
ok("Só mensal e anual à venda", LISTA_PERIODOS.map((p) => p.id).join() === "mensal,anual");
ok("Bimestral não aceito em novo checkout", !isPeriodo("bimestral") && !isPeriodo("pro"));
ok("Assinantes antigos reconhecidos", periodoDoLookup("operah_bimestral_brl") === "bimestral" && periodoDoLookup("operah_anual_brl") === "anual" && periodoDoLookup("barbrix_pro_brl") === "mensal");
ok("Qualquer preço libera o plano completo", planoDoPreco("barbrix_mensal_brl") === "pro" && planoDoPreco("operah_anual_brl_v2") === "pro");
if (f) process.exit(1);
