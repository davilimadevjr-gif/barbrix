/* eslint-disable @typescript-eslint/no-explicit-any -- linhas de SQL sem tipo, só em teste */
import { beforeAll, describe, expect, it } from "vitest";
import { criarBanco } from "./banco-memoria";

const DONO = "00000000-0000-4000-8000-00000000000a";
const OUTRO = "00000000-0000-4000-8000-00000000000b";
const ADM = "00000000-0000-4000-8000-00000000000d";
let db: Awaited<ReturnType<typeof criarBanco>>;
let loja = "", ana = "", corte = "";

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
const rpc = (user: string, sql: string, p?: unknown[]) => como(user, async () => (await q(`SELECT ${sql} r`, p))[0].r);
const marcar = async (total: number, cliente = "Maria Souza", dias = 1) =>
  (await q(
    "INSERT INTO agendamentos(barbearia_id,cliente,cliente_whatsapp,barbeiro_id,servico_id,data_hora,status,total,lido) VALUES ($1,$2,'85988887777',$3,$4,$5,'confirmado',$6,true) RETURNING id",
    [loja, cliente, ana, corte, `${new Date(Date.now() + dias * 86_400_000).toISOString().slice(0, 10)}T10:00`, total],
  ))[0].id as string;
const concluir = (id: string, forma: string | null) => q("UPDATE agendamentos SET status='concluido', forma_pagamento=$2 WHERE id=$1", [id, forma]);

beforeAll(async () => {
  db = await criarBanco();
  await db.exec(`INSERT INTO auth.users(id,email) VALUES ('${DONO}','dono@exemplo.test'),('${OUTRO}','outro@exemplo.test'),('${ADM}','adm@exemplo.test')`);
  await q("INSERT INTO user_roles(user_id,role) VALUES ($1,'admin') ON CONFLICT DO NOTHING", [ADM]);
  loja = (await q("INSERT INTO barbearias(owner_id,nome,slug,logo,whatsapp,endereco) VALUES ($1,'Loja','loja-a','XX','85999990000','') RETURNING id", [DONO]))[0].id;
  ana = (await q("INSERT INTO barbeiros(barbearia_id,nome,foto) VALUES ($1,'Ana','') RETURNING id", [loja]))[0].id;
  corte = (await q("INSERT INTO servicos(barbearia_id,nome,categoria,duracao,preco) VALUES ($1,'Corte','Cabelo',30,50) RETURNING id", [loja]))[0].id;
}, 180_000);

describe("caixa", () => {
  it("só o dono abre, e só um por vez", async () => {
    expect(await rpc(OUTRO, "caixa_abrir($1,100)", [loja])).toMatchObject({ ok: false });
    expect(await rpc(OUTRO, "caixa_situacao($1)", [loja])).toBeNull();
    expect(await rpc(DONO, "caixa_abrir($1,100)", [loja])).toEqual({ ok: true });
    expect(await rpc(DONO, "caixa_abrir($1,100)", [loja])).toMatchObject({ ok: false, erro: "O caixa já está aberto." });
  });

  it("soma o que foi pago no período e calcula o dinheiro esperado", async () => {
    await concluir(await marcar(50, "Maria", 1), "dinheiro");
    await concluir(await marcar(70, "João", 2), "pix");
    await concluir(await marcar(30, "Sem pagamento", 3), null);
    await q("INSERT INTO pedidos(barbearia_id,status,forma_pagamento,total) VALUES ($1,'pago','dinheiro',20),($1,'pendente',NULL,99)", [loja]);
    expect(await rpc(DONO, "caixa_movimentar($1,'sangria',500,'Banco')", [loja])).toMatchObject({ ok: false });
    expect(await rpc(DONO, "caixa_movimentar($1,'sangria',40,'Depósito')", [loja])).toEqual({ ok: true });
    expect(await rpc(DONO, "caixa_movimentar($1,'suprimento',10,'Troco')", [loja])).toEqual({ ok: true });
    const s = await rpc(DONO, "caixa_situacao($1)", [loja]);
    expect(s.aberto.resumo).toMatchObject({ total: 140, por_forma: { dinheiro: 70, pix: 70 }, por_origem: { atendimentos: 120, loja: 20 }, dinheiro_esperado: 140 });
  });

  it("corrigir a forma não muda a data; desfazer a conclusão tira do caixa", async () => {
    const id = (await q("SELECT id FROM agendamentos WHERE cliente='Maria'"))[0].id;
    const antes = (await q("SELECT pago_em::text p FROM agendamentos WHERE id=$1", [id]))[0].p;
    await concluir(id, "debito");
    expect((await q("SELECT pago_em::text p FROM agendamentos WHERE id=$1", [id]))[0].p).toBe(antes);
    await q("UPDATE agendamentos SET status='confirmado' WHERE id=$1", [id]);
    expect((await q("SELECT pago_em FROM agendamentos WHERE id=$1", [id]))[0].pago_em).toBeNull();
    await concluir(id, "dinheiro");
  });

  it("fecha com a diferença e guarda a fotografia", async () => {
    expect(await rpc(DONO, "caixa_fechar($1,135,'faltou troco')", [loja])).toEqual({ ok: true, diferenca: -5 });
    await concluir(await marcar(500, "Depois", 4), "dinheiro");
    const s = await rpc(DONO, "caixa_situacao($1)", [loja]);
    expect(s.aberto).toBeNull();
    expect(s.historico[0].resumo).toMatchObject({ total: 140, diferenca: -5 });
    await como(DONO, async () => {
      await expect(q("UPDATE caixa_sessoes SET valor_contado=999")).rejects.toThrow(/permission denied/);
    });
  });
});

describe("agenda externa", () => {
  it("o link entrega a agenda sem telefone e morre ao gerar outro", async () => {
    expect(await rpc(OUTRO, "agenda_link_criar($1,NULL)", [loja])).toMatchObject({ ok: false });
    const a = await rpc(DONO, "agenda_link_criar($1,NULL)", [loja]);
    const eventos = async (t: string) => (await q("SELECT agenda_link_eventos($1) r", [t]))[0].r;
    const r = await eventos(a.token);
    expect(r.nome).toBe("Loja");
    expect(r.eventos.length).toBeGreaterThan(0);
    expect(JSON.stringify(r)).not.toContain("8888");
    expect(JSON.stringify(r)).not.toContain("Souza");
    const b = await rpc(DONO, "agenda_link_criar($1,NULL)", [loja]);
    expect(await eventos(a.token)).toBeNull();
    const [link] = await rpc(DONO, "agenda_links_listar($1)", [loja]);
    expect(await rpc(OUTRO, "agenda_link_remover($1)", [link.id])).toMatchObject({ ok: false });
    expect(await rpc(DONO, "agenda_link_remover($1)", [link.id])).toEqual({ ok: true });
    expect(await eventos(b.token)).toBeNull();
    await como(DONO, async () => {
      await expect(q("SELECT agenda_link_eventos($1)", [b.token])).rejects.toThrow(/permission denied/);
    });
  });
});

describe("superadmin", () => {
  it("só adm vê métricas, registros e muda limites, com registro", async () => {
    for (const f of ["admin_metricas()", "admin_registros()", "admin_planos()", "admin_plano_salvar('pro',1,1,true,true,true,true,0)"]) {
      await expect(rpc(DONO, f)).rejects.toThrow(/Sem acesso/);
    }
    await rpc(ADM, "admin_plano_salvar('mensal',6,200,false,false,false,true,0)");
    expect((await q("SELECT max_barbeiros, ia_conversas_mes FROM planos_limites WHERE plano='mensal'"))[0]).toEqual({ max_barbeiros: 6, ia_conversas_mes: 200 });
    await expect(rpc(ADM, "admin_plano_salvar('mensal',0,200,false,false,false,true,0)")).rejects.toThrow(/Confira/);
    expect((await rpc(ADM, "admin_registros()"))[0]).toMatchObject({ acao: "editar_plano", adm: "adm@exemplo.test" });
    await q("INSERT INTO ia_chamadas(barbearia_id,tipo,nome,ok) VALUES ($1,'modelo','timeout',false)", [loja]);
    const m = await rpc(ADM, "admin_metricas()");
    // O banco de teste já nasce com estabelecimentos das migrações.
    expect(m.ativos_30).toBe(1);
    expect(m.falhas).toContainEqual(expect.objectContaining({ origem: "Atendente IA", quantidade: 1, erro: "timeout" }));
  });
});
