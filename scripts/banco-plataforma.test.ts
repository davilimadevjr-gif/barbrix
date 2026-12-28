/* eslint-disable @typescript-eslint/no-explicit-any -- linhas de SQL sem tipo, só em teste */
import { beforeAll, describe, expect, it } from "vitest";
import { criarBanco } from "./banco-memoria";

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
type Banco = Awaited<ReturnType<typeof criarBanco>>;
let db: Banco;
let lojaA = "", lojaB = "", barbeiro = "", servico = "";

const q = async <T = Record<string, any>>(sql: string, p?: unknown[]) => (await db.query<T>(sql, p)).rows as T[];

async function como<T = Record<string, any>>(papel: "anon" | "authenticated" | "service_role", uid: string, sql: string, p?: unknown[]) {
  await db.exec(`SET ROLE ${papel}; SELECT set_config('request.jwt.claim.sub','${uid}',false), set_config('request.jwt.claim.role','${papel}',false)`);
  try {
    return (await db.query<T>(sql, p)).rows as T[];
  } finally {
    await db.exec("RESET ROLE; SELECT set_config('request.jwt.claim.sub','',false), set_config('request.jwt.claim.role','',false)");
  }
}

async function agendar(dia: string, hora: string, status = "confirmado", telefone = "85988887777") {
  const [a] = await q<{ id: string }>(
    `INSERT INTO agendamentos (barbearia_id, cliente, cliente_whatsapp, barbeiro_id, servico_id, data_hora, status, total, lido)
     VALUES ($1,'Cliente Teste',$2,$3,$4,$5,$6,50,false) RETURNING id`,
    [lojaA, telefone, barbeiro, servico, `${dia}T${hora}`, status],
  );
  return a!.id;
}

beforeAll(async () => {
  db = await criarBanco();
  await db.exec(`INSERT INTO auth.users(id,email) VALUES ('${A}','a@exemplo.test'),('${B}','b@exemplo.test')`);
  const loja = async (dono: string, slug: string) =>
    (await q<{ id: string }>(`INSERT INTO barbearias(owner_id,nome,slug,logo,whatsapp,endereco) VALUES ($1,$2,$2,'XX','85999990000','') RETURNING id`, [dono, slug]))[0]!.id;
  lojaA = await loja(A, "loja-a");
  lojaB = await loja(B, "loja-b");
  barbeiro = (await q<{ id: string }>(`INSERT INTO barbeiros(barbearia_id,nome,foto) VALUES ($1,'Profissional','') RETURNING id`, [lojaA]))[0]!.id;
  servico = (await q<{ id: string }>(`INSERT INTO servicos(barbearia_id,nome,categoria,duracao,preco) VALUES ($1,'Corte','Cabelo',30,50) RETURNING id`, [lojaA]))[0]!.id;
  await q(`INSERT INTO barbeiro_servicos(barbearia_id,barbeiro_id,servico_id) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`, [lojaA, barbeiro, servico]);
}, 180_000);

describe("funções expostas", () => {
  it("dono não executa funções exclusivas do servidor", async () => {
    await expect(como("authenticated", A, "SELECT * FROM automacoes_candidatos(10)")).rejects.toThrow(/permission denied/);
    await expect(como("authenticated", A, "SELECT cliente_optout($1,'85988887777',true)", [lojaB])).rejects.toThrow(/permission denied/);
    await expect(como("authenticated", A, "SELECT cliente_bloqueado($1,'85988887777')", [lojaB])).rejects.toThrow(/permission denied/);
  });

  // Se este teste falhar, uma função SECURITY DEFINER nova ficou aberta: revogue ou confira a checagem de dono.
  it("lista de funções privilegiadas abertas a usuários não muda sem revisão", async () => {
    const r = await q<{ f: string }>(
      `SELECT p.proname || ' ' || CASE WHEN has_function_privilege('anon', p.oid, 'execute') THEN 'anon' ELSE 'logado' END AS f
       FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.prosecdef AND p.prorettype <> 'trigger'::regtype
         AND has_function_privilege('authenticated', p.oid, 'execute') ORDER BY 1`,
    );
    expect(r.map((x) => x.f)).toMatchSnapshot();
  });
});

describe("histórico de agendamentos", () => {
  it("registra criação e mudança, só o dono lê e ninguém escreve à mão", async () => {
    const id = await agendar("2027-03-01", "09:00");
    await como("authenticated", A, "SELECT painel_cancelar_agendamento($1)", [id]);
    const h = await como<{ acao: string; mudancas: any; autor: string | null }>("authenticated", A,
      "SELECT acao, mudancas, autor FROM agendamento_historico WHERE agendamento_id=$1 ORDER BY id", [id]);
    expect(h.map((x) => x.acao)).toEqual(["criado", "alterado"]);
    expect(h[1]!.mudancas.status).toEqual(["confirmado", "cancelado"]);
    expect(h[1]!.autor).toBe(A);
    expect(await como("authenticated", B, "SELECT * FROM agendamento_historico")).toEqual([]);
    await expect(como("authenticated", A, "DELETE FROM agendamento_historico")).rejects.toThrow(/permission denied/);
  });

  it("nota interna é salva só pelo dono", async () => {
    const id = await agendar("2027-03-01", "11:00");
    const salvar = (uid: string) => como<{ ok: boolean }>("authenticated", uid, "SELECT painel_salvar_nota($1,'alergia a lâmina') ok", [id]);
    expect((await salvar(B))[0]!.ok).toBe(false);
    expect((await salvar(A))[0]!.ok).toBe(true);
    expect((await q("SELECT nota_interna FROM agendamentos WHERE id=$1", [id]))[0]!.nota_interna).toBe("alergia a lâmina");
  });

  it("remarcar libera um novo lembrete", async () => {
    const id = await agendar("2027-03-01", "10:00");
    await q("INSERT INTO lembretes(barbearia_id,agendamento_id,horas,canal,status) VALUES ($1,$2,24,'whatsapp','enviado')", [lojaA, id]);
    await q("UPDATE agendamentos SET data_hora='2027-03-02T10:00' WHERE id=$1", [id]);
    expect(await q("SELECT * FROM lembretes WHERE agendamento_id=$1", [id])).toEqual([]);
  });
});

describe("ficha do cliente", () => {
  it("notas e etiquetas ficam isoladas por estabelecimento", async () => {
    await como("authenticated", A, "UPDATE clientes SET observacoes='prefere tesoura', tags='{vip}' WHERE barbearia_id=$1", [lojaA]);
    expect((await q("SELECT observacoes FROM clientes WHERE barbearia_id=$1", [lojaA]))[0]!.observacoes).toBe("prefere tesoura");
    await como("authenticated", B, "UPDATE clientes SET observacoes='invadido'");
    expect((await q("SELECT count(*)::int n FROM clientes WHERE observacoes='invadido'"))[0]!.n).toBe(0);
  });

  it("cliente bloqueado não reserva pelo site nem pelo atendente, mas a equipe marca", async () => {
    await q("UPDATE clientes SET bloqueado_online=true WHERE barbearia_id=$1", [lojaA]);
    const [site] = await como<{ r: any }>("service_role", "",
      "SELECT criar_agendamento('loja-a',$1,$2,NULL,'2027-03-03T09:00','Cliente Teste','85988887777','ip-teste',$3) r", [barbeiro, servico, "s".repeat(40)]);
    expect(site!.r).toMatchObject({ ok: false, codigo: "bloqueado" });
    const [ia] = await como<{ r: any }>("service_role", "",
      "SELECT ia_criar_agendamento($1,'85988887777',$2,$3,'2027-03-03T09:00','Cliente Teste') r", [lojaA, servico, barbeiro]);
    expect(ia!.r).toMatchObject({ ok: false, codigo: "bloqueado" });
    await expect(agendar("2027-03-03", "09:00")).resolves.toBeTruthy();
  });
});

describe("indicadores de clientes", () => {
  it("separa novos de recorrentes e soma o que falta receber", async () => {
    await agendar("2026-01-10", "09:00", "concluido");
    await agendar("2026-02-10", "09:00", "concluido");
    await agendar("2026-02-11", "09:00", "concluido", "85911112222");
    const sql = "SELECT indicadores_clientes($1,'2026-02-01','2026-02-28') r";
    const [dono] = await como<{ r: any }>("authenticated", A, sql, [lojaA]);
    expect(dono!.r).toMatchObject({ novos: 1, recorrentes: 1, a_receber_qtd: 2 });
    expect(Number(dono!.r.a_receber)).toBe(100);
    const [outro] = await como<{ r: any }>("authenticated", B, sql, [lojaA]);
    expect(outro!.r).toBeNull();
  });
});
