// Preços do plano único: bun scripts/teste-periodos.ts
import { LISTA_PERIODOS, PERIODOS, economia, isPeriodo, periodoDoLookup, porMes } from "../src/lib/periodos";
import { planoDoPreco } from "../src/lib/assinatura.server";
let f = 0;
const ok = (n: string, c: boolean) => { if (!c) f++; console.log(`${c ? "OK   " : "FALHA"} ${n}`); };
ok("Mensal R$ 60", PERIODOS.mensal.total === 60 && porMes(PERIODOS.mensal) === 60);
ok("Anual R$ 576 com 20% de desconto (12 x 48)", PERIODOS.anual.total === 576 && porMes(PERIODOS.anual) === 48 && economia(PERIODOS.anual) === 144);
ok("Anual de R$ 720 continua reconhecido", periodoDoLookup("operah_anual_brl_v2") === "anual");
ok("Só mensal e anual à venda", LISTA_PERIODOS.map((p) => p.id).join() === "mensal,anual");
ok("Bimestral não aceito em novo checkout", !isPeriodo("bimestral") && !isPeriodo("pro"));
ok("Assinantes antigos reconhecidos", periodoDoLookup("operah_bimestral_brl") === "bimestral" && periodoDoLookup("operah_anual_brl") === "anual" && periodoDoLookup("barbrix_pro_brl") === "mensal");
ok("Qualquer preço libera o plano completo", planoDoPreco("barbrix_mensal_brl") === "pro" && planoDoPreco("operah_anual_brl_v2") === "pro");
if (f) process.exit(1);
