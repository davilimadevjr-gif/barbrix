/* eslint-disable @typescript-eslint/no-explicit-any -- linhas de SQL sem tipo, só em teste */
import { beforeAll, describe, expect, it } from "vitest";
import { criarBanco } from "./banco-memoria";
import { processarCampanhas, processarListaEspera } from "../src/lib/divulgacao.server";

const DONO = "00000000-0000-4000-8000-00000000000a";
const OUTRO = "00000000-0000-4000-8000-00000000000b";
const SEGREDO = "s".repeat(40);
let db: Awaited<ReturnType<typeof criarBanco>>;
let loja = "", ana = "", corte = "", barba = "";

const q = async <T = any>(sql: string, p?: unknown[]) => (await db.query<T>(sql, p)).rows as T[];
async function como<T>(user: string, fn: () => Promise<T>) {
  await q("SELECT set_config('request.jwt.claim.sub',$1,false), set_config('request.jwt.claim.role','authenticated',false)", [user]);
  await db.exec("SET ROLE authenticated");
  try {
    return await fn();
  } finally {
    await db.exec("RESET ROLE");
    await q("SELECT set_config('request.jwt.claim.sub','',false), set_config('request.jwt.claim.role','',false)");
  }
}
const dono = (sql: string, p?: unknown[]) => como(DONO, async () => (await q(`SELECT ${sql} r`, p))[0].r);
const dia = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const reservar = async (hora: string, tel: string, cupom: string | null = null, quando = dia(3)) =>
  (await q("SELECT criar_agendamento('loja-a',$1,$2,NULL,$3,'Cliente Teste',$4,'ip',$5,NULL,$6) r", [ana, corte, `${quando}T${hora}`, tel, SEGREDO, cupom]))[0].r;

beforeAll(async () => {
  db = await criarBanco();
  await db.exec(`INSERT INTO auth.users(id,email) VALUES ('${DONO}','d@exemplo.test'),('${OUTRO}','o@exemplo.test')`);
  loja = (await q("INSERT INTO barbearias(owner_id,nome,slug,logo,whatsapp,endereco,limite_tentativas_hora,max_agendamentos_abertos) VALUES ($1,'Loja','loja-a','XX','85999990000','',100,20) RETURNING id", [DONO]))[0].id;
  ana = (await q("INSERT INTO barbeiros(barbearia_id,nome,foto) VALUES ($1,'Ana','') RETURNING id", [loja]))[0].id;
  for (let d = 0; d < 7; d++)
    await q("INSERT INTO barbeiro_horarios(barbearia_id,barbeiro_id,dia_semana,inicio,fim) VALUES ($1,$2,$3,'09:00','11:00')", [loja, ana, d]);
  const servico = async (nome: string, preco: number) => (await q("INSERT INTO servicos(barbearia_id,nome,categoria,duracao,preco) VALUES ($1,$2,'Cabelo',30,$3) RETURNING id", [loja, nome, preco]))[0].id as string;
  corte = await servico("Corte", 50);
  barba = await servico("Barba", 40);
  await q("INSERT INTO barbeiro_servicos(barbearia_id,barbeiro_id,servico_id) VALUES ($1,$2,$3),($1,$2,$4)", [loja, ana, corte, barba]).catch(() => {});
}, 180_000);

describe("promoções e cupons", () => {
  it("só o dono do estabelecimento cadastra", async () => {
    await como(OUTRO, async () => {
      await expect(q("INSERT INTO cupons(barbearia_id,codigo,tipo,valor) VALUES ($1,'ROUBO','percentual',99)", [loja])).rejects.toThrow();
    });
    await como(DONO, async () => {
      await q("INSERT INTO promocoes(barbearia_id,nome,tipo,valor,servico_ids) VALUES ($1,'Semana do corte','percentual',10,ARRAY[$2]::uuid[])", [loja, corte]);
      await q("INSERT INTO cupons(barbearia_id,codigo,tipo,valor,limite_usos) VALUES ($1,'BEMVINDO','valor',20,2)", [loja]);
    });
  });

  it("aplica a promoção sozinha e reduz os itens junto", async () => {
    const r = await reservar("09:00", "85911110001");
    expect(r).toMatchObject({ ok: true, total: 45, desconto: 5, desconto_nome: "Semana do corte" });
    expect(Number((await q("SELECT sum(preco) s FROM agendamento_itens WHERE agendamento_id=$1", [r.id]))[0].s)).toBe(45);
  });

  it("cupom maior que a promoção substitui; não soma", async () => {
    expect(await reservar("09:30", "85911110002", " bemvindo ")).toMatchObject({ ok: true, total: 30, desconto: 20, desconto_nome: "Cupom BEMVINDO" });
  });

  it("cupom recusado desfaz a reserva", async () => {
    const antes = (await q("SELECT count(*) n FROM agendamentos"))[0].n;
    expect(await reservar("10:00", "85911110002", "BEMVINDO")).toMatchObject({ ok: false, erro: "Você já usou este cupom." });
    expect(await reservar("10:00", "85911110003", "NAOEXISTE")).toMatchObject({ ok: false, codigo: "cupom" });
    expect((await q("SELECT count(*) n FROM agendamentos"))[0].n).toBe(antes);
  });

  it("respeita o limite de usos e devolve o uso ao cancelar", async () => {
    const segundo = await reservar("10:00", "85911110003", "BEMVINDO");
    expect(segundo).toMatchObject({ ok: true });
    expect(await reservar("10:30", "85911110004", "BEMVINDO")).toMatchObject({ ok: false, erro: "Este cupom já esgotou." });
    await q("UPDATE agendamentos SET status='cancelado' WHERE id=$1", [segundo.id]);
    expect(await reservar("10:30", "85911110004", "BEMVINDO")).toMatchObject({ ok: true, total: 30 });
  });

  it("a prévia calcula sem criar nada", async () => {
    const r = (await q("SELECT previa_desconto('loja-a',NULL,$1,$2,'','ip2') r", [JSON.stringify([{ servico_id: corte }, { servico_id: barba }]), `${dia(4)}T09:00`]))[0].r;
    expect(r).toMatchObject({ ok: true, subtotal: 90, desconto: 5 });
  });
});

describe("avaliações", () => {
  it("só quem foi atendido, uma vez, e o dono não muda a nota", async () => {
    const id = (await q("SELECT id FROM agendamentos WHERE cliente_whatsapp LIKE '%911110001' LIMIT 1"))[0].id;
    const avaliar = async (tel: string) => (await q("SELECT avaliar_atendimento('loja-a',$1,$2,4,'Muito bom') r", [tel, id]))[0].r;
    expect(await avaliar("85911110001")).toMatchObject({ ok: false });
    await q("UPDATE agendamentos SET status='concluido' WHERE id=$1", [id]);
    expect(await avaliar("85911119999")).toMatchObject({ ok: false });
    expect(await avaliar("85911110001")).toEqual({ ok: true });
    expect(await avaliar("85911110001")).toMatchObject({ ok: false });
    await como(DONO, async () => {
      await expect(q("UPDATE avaliacoes SET nota=5")).rejects.toThrow(/permission denied/);
      await q("UPDATE avaliacoes SET resposta='Obrigado!'");
    });
    await como(OUTRO, async () => expect(await q("SELECT * FROM avaliacoes")).toHaveLength(0));
    const v = (await q("SELECT vitrine_publica('loja-a') r"))[0].r;
    expect(v).toMatchObject({ total: 1, media: 4, avaliacoes: [{ nome: "Cliente", nota: 4, resposta: "Obrigado!" }], promocoes: [{ nome: "Semana do corte", servicos: ["Corte"] }] });
    expect(JSON.stringify(v)).not.toContain("911110001");
  });
});

describe("lista de espera e disparos", () => {
  const canal = (ok = true) => {
    const enviados: { tel: string; texto: string }[] = [];
    return { enviados, nome: "teste", pronto: async () => true, enviar: async (_b: string, tel: string, p: { texto: string }) => { enviados.push({ tel, texto: p.texto }); return { ok }; } };
  };
  /** Mesma interface do cliente do Supabase usada pelo envio, sobre o banco de teste. */
  const banco = {
    rpc: async (fn: string, args: Record<string, unknown> = {}) => {
      const nomes = Object.keys(args);
      return { data: await q(`SELECT * FROM ${fn}(${nomes.map((n, i) => `${n} => $${i + 1}`).join(",")})`, Object.values(args)).then((r) => r.map((x: any) => (x.data instanceof Date ? { ...x, data: x.data.toISOString().slice(0, 10) } : x))), error: null };
    },
    from: (t: string) => ({
      update: (v: Record<string, unknown>) => ({
        eq: (c: string, id: unknown) => {
          const nomes = Object.keys(v);
          return q(`UPDATE ${t} SET ${nomes.map((n, i) => `${n}=$${i + 1}`).join(",")} WHERE ${c}=$${nomes.length + 1}`, [...Object.values(v), id]);
        },
      }),
    }),
  };

  it("avisa só quando abre vaga, uma vez", async () => {
    await q("INSERT INTO whatsapp_config(barbearia_id,ativo) VALUES ($1,true) ON CONFLICT (barbearia_id) DO UPDATE SET ativo=true", [loja]);
    const lotado = dia(5);
    const ids: string[] = [];
    for (const [i, h] of ["09:00", "09:30", "10:00", "10:30"].entries()) ids.push((await reservar(h, `8592222000${i}`, null, lotado)).id);
    const entrar = async (tel: string) => (await q("SELECT entrar_lista_espera('loja-a','Fila',$1,$2,NULL,$3,'ip3') r", [tel, corte, lotado]))[0].r;
    expect(await entrar("85933330001")).toEqual({ ok: true });
    expect(await entrar("85933330001")).toEqual({ ok: true });
    expect(await q("SELECT 1 FROM lista_espera")).toHaveLength(1);
    const c = canal();
    expect(await processarListaEspera({ db: banco, canal: c }, "https://exemplo.test")).toBe(0);
    await q("UPDATE agendamentos SET status='cancelado' WHERE id=$1", [ids[1]]);
    expect(await processarListaEspera({ db: banco, canal: c }, "https://exemplo.test")).toBe(1);
    expect(c.enviados[0]!.texto).toContain("https://exemplo.test/b/loja-a");
    expect(await processarListaEspera({ db: banco, canal: c }, "")).toBe(0);
  });

  it("respeita quem pediu para parar e não reenvia", async () => {
    await q("UPDATE clientes SET optout=true WHERE whatsapp LIKE '%911110001'");
    const total = await dono("campanha_contar($1,'todos',0,NULL)", [loja]);
    expect(total).toBeGreaterThan(2);
    expect(await como(OUTRO, async () => (await q("SELECT campanha_contar($1,'todos',0,NULL) r", [loja]))[0].r)).toBe(0);
    expect(await dono("campanha_criar($1,'Fim de ano','Agenda aberta!','todos',0,NULL)", [loja])).toMatchObject({ ok: true, total });
    expect(await dono("campanha_criar($1,'Outra','Mais uma!','todos',0,NULL)", [loja])).toMatchObject({ ok: false });
    await q("UPDATE clientes SET optout=true WHERE whatsapp LIKE '%911110002'");
    // Fixa o fuso para a janela de 9h às 20h não depender da hora em que o teste roda.
    await q("UPDATE barbearias SET fuso=(SELECT name FROM pg_timezone_names WHERE name LIKE 'Etc/GMT%' AND extract(hour FROM now() AT TIME ZONE name)=12 LIMIT 1)");
    const c = canal();
    let enviados = 0;
    for (let i = 0; i < 3; i++) enviados += await processarCampanhas({ db: banco, canal: c });
    expect(enviados).toBe(Math.min(total - 1, 30));
    expect(c.enviados.some((e) => /911110001|911110002/.test(e.tel))).toBe(false);
    expect((await dono("campanhas_resumo($1)", [loja]))[0]).toMatchObject({ status: "concluida", pulados: 1 });
    // Quem recebeu agora fica 7 dias fora do próximo.
    expect(await dono("campanha_contar($1,'todos',0,NULL)", [loja])).toBe(0);
  });

  it("navegador não aciona as funções de envio nem lê as filas", async () => {
    await como(DONO, async () => {
      await expect(q("SELECT * FROM campanha_reservar(10)")).rejects.toThrow(/permission denied/);
      await expect(q("SELECT * FROM espera_reservar(10)")).rejects.toThrow(/permission denied/);
      await expect(q("SELECT * FROM campanha_envios")).rejects.toThrow(/permission denied/);
    });
  });
});
