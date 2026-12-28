/* eslint-disable @typescript-eslint/no-explicit-any -- linhas de SQL sem tipo, só em teste */
import { beforeAll, describe, expect, it } from "vitest";
import { criarBanco } from "./banco-memoria";

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
let db: Awaited<ReturnType<typeof criarBanco>>;
let loja = "", outraLoja = "", ana = "", bia = "", corte = "", barba = "", servicoB = "", adicional = "", longo = "";

const q = async <T = any>(sql: string, p?: unknown[]) => (await db.query<T>(sql, p)).rows as T[];
async function como<T = any>(papel: "anon" | "authenticated" | "service_role", uid: string, sql: string, p?: unknown[]) {
  await db.exec(`SET ROLE ${papel}; SELECT set_config('request.jwt.claim.sub','${uid}',false), set_config('request.jwt.claim.role','${papel}',false)`);
  try {
    return (await db.query<T>(sql, p)).rows as T[];
  } finally {
    await db.exec("RESET ROLE; SELECT set_config('request.jwt.claim.sub','',false), set_config('request.jwt.claim.role','',false)");
  }
}

// Daqui a alguns dias, para cair dentro da antecedência máxima (30 dias).
const dia = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const itens = (...l: object[]) => JSON.stringify(l);
const horarios = (i: string, data: string, barbeiro: string | null = null) =>
  como<{ horario: string; barbeiros: string[] }>("anon", "", "SELECT horario, barbeiros FROM buscar_horarios_publico('loja-a',$1,$2,$3,$4::jsonb)", [corte, barbeiro, data, i]);
const reservar = async (i: string | null, quando: string, barbeiro: string | null = ana, telefone = "85988887777") =>
  (await como<{ r: any }>("service_role", "",
    "SELECT criar_agendamento('loja-a',$1,$2,NULL,$3,'Cliente Teste',$4,'ip',$5,$6::jsonb) r",
    [barbeiro, corte, quando, telefone, "s".repeat(40), i]))[0]!.r;

beforeAll(async () => {
  db = await criarBanco();
  await db.exec(`INSERT INTO auth.users(id,email) VALUES ('${A}','a@exemplo.test'),('${B}','b@exemplo.test')`);
  const nova = async (dono: string, slug: string) =>
    (await q(`INSERT INTO barbearias(owner_id,nome,slug,logo,whatsapp,endereco) VALUES ($1,$2,$2,'XX','85999990000','') RETURNING id`, [dono, slug]))[0].id as string;
  loja = await nova(A, "loja-a");
  outraLoja = await nova(B, "loja-b");
  await q("UPDATE barbearias SET limite_tentativas_hora=100, max_agendamentos_abertos=20, passo_grade=30, antecedencia_min=0, antecedencia_max_dias=30");
  const barbeiro = async (nome: string) => (await q(`INSERT INTO barbeiros(barbearia_id,nome,foto) VALUES ($1,$2,'') RETURNING id`, [loja, nome]))[0].id as string;
  ana = await barbeiro("Ana");
  bia = await barbeiro("Bia");
  const servico = async (l: string, nome: string, duracao: number, preco: number, margem = 0) =>
    (await q(`INSERT INTO servicos(barbearia_id,nome,categoria,duracao,preco,margem_min) VALUES ($1,$2,'Cabelo',$3,$4,$5) RETURNING id`, [l, nome, duracao, preco, margem]))[0].id as string;
  corte = await servico(loja, "Corte", 30, 50, 10);
  barba = await servico(loja, "Barba", 30, 35, 5);
  servicoB = await servico(outraLoja, "De outra loja", 30, 10);
  await q("DELETE FROM barbeiro_horarios");
  await q(`INSERT INTO barbeiro_horarios(barbearia_id,barbeiro_id,dia_semana,inicio,fim) SELECT $1,b,d,'09:00','12:00' FROM unnest($2::uuid[]) b, generate_series(0,6) d`, [loja, `{${ana},${bia}}`]);
  await q("DELETE FROM barbeiro_servicos WHERE barbeiro_id=$1 AND servico_id=$2", [bia, barba]);
  adicional = (await como("authenticated", A, "INSERT INTO adicionais(barbearia_id,nome,duracao,preco) VALUES ($1,'Sobrancelha',15,20) RETURNING id", [loja]))[0].id;
  await como("authenticated", A, "SELECT salvar_opcoes_servico($1,$2::jsonb,$3::uuid[],'{}')", [corte, itens({ nome: "Cabelo longo", duracao: 60, preco: 80 }), `{${adicional}}`]);
  longo = (await q("SELECT id FROM servico_variacoes WHERE servico_id=$1", [corte]))[0].id;
}, 180_000);

describe("opções do serviço", () => {
  it("outro estabelecimento não lê nem altera", async () => {
    for (const t of ["servico_variacoes", "adicionais", "servico_adicionais"]) {
      expect(await como("authenticated", B, `SELECT * FROM ${t}`)).toEqual([]);
    }
    await expect(como("authenticated", B, "SELECT salvar_opcoes_servico($1,'[]','{}','{}')", [corte])).rejects.toThrow(/Sem acesso/);
    await expect(como("authenticated", A, "SELECT salvar_opcoes_servico($1,'[]','{}',$2::uuid[])", [corte, `{${servicoB}}`])).rejects.toThrow(/foreign key/);
    await expect(como("anon", "", "SELECT * FROM adicionais")).rejects.toThrow(/permission denied/);
    expect(await q("SELECT * FROM servico_variacoes")).toHaveLength(1);
  });

  it("a página pública mostra variações e esconde o que não é reservável", async () => {
    const catalogo = async () => (await como<{ c: any }>("anon", "", "SELECT catalogo_publico('loja-a') c"))[0]!.c;
    const c = (await catalogo()).servicos.find((s: any) => s.id === corte);
    expect(c.variacoes[0].nome).toBe("Cabelo longo");
    expect(c.adicionais[0].nome).toBe("Sobrancelha");
    await q("UPDATE servicos SET online=false WHERE id=$1", [barba]);
    expect((await catalogo()).servicos.map((s: any) => s.id)).toEqual([corte]);
    expect(await horarios(itens({ servico_id: barba }), dia(2))).toEqual([]);
    await q("UPDATE servicos SET online=true WHERE id=$1", [barba]);
  });
});

describe("vários serviços", () => {
  it("só oferece quem faz todos e reserva a duração somada", async () => {
    const data = dia(3);
    const livres = await horarios(itens({ servico_id: corte }, { servico_id: barba }), data);
    expect(livres.every((h) => h.barbeiros.length === 1 && h.barbeiros[0] === ana)).toBe(true);
    // 30 + 30 + maior limpeza (10) = 70 min num expediente de 09:00 a 12:00.
    expect(livres.map((h) => h.horario)).toEqual(["09:00", "09:30", "10:00", "10:30"]);
  });

  it("grava itens, total e fim; depois não deixa sobrepor", async () => {
    const data = dia(4);
    const pedido = itens({ servico_id: corte, variacao_id: longo, adicionais: [adicional] }, { servico_id: barba });
    const r = await reservar(pedido, `${data}T09:00`, null);
    expect(r).toMatchObject({ ok: true, barbeiro_id: ana });
    expect(Number(r.total)).toBe(135); // 80 + 20 + 35
    const [a] = await q("SELECT resumo, extract(epoch FROM fim-inicio)/60 AS min FROM agendamentos WHERE id=$1", [r.id]);
    expect(a.resumo).toBe("Corte (Cabelo longo) + Sobrancelha + Barba");
    expect(Number(a.min)).toBe(115); // 60 + 15 + 30 + 10
    expect(await q("SELECT 1 FROM agendamento_itens WHERE agendamento_id=$1", [r.id])).toHaveLength(3);
    expect(await reservar(null, `${data}T10:00`, ana, "85911112222")).toMatchObject({ ok: false, codigo: "horario_indisponivel" });
    expect(await como("authenticated", B, "SELECT * FROM agendamento_itens")).toEqual([]);
  });

  it("remarcar mantém a duração reservada", async () => {
    const r = await reservar(itens({ servico_id: corte }, { servico_id: barba }), `${dia(5)}T09:00`);
    // Mudar o cadastro depois não encolhe o que já foi marcado.
    await q("UPDATE servicos SET duracao=15 WHERE id=$1", [corte]);
    const [m] = await como("authenticated", A, "SELECT painel_remarcar_agendamento($1,$2,false) r", [r.id, `${dia(6)}T09:30`]);
    expect(m.r.ok).toBe(true);
    expect(Number((await q("SELECT extract(epoch FROM fim-inicio)/60 AS min FROM agendamentos WHERE id=$1", [r.id]))[0].min)).toBe(70);
    await q("UPDATE servicos SET duracao=30 WHERE id=$1", [corte]);
  });

  it("recusa itens inválidos ou de outro estabelecimento", async () => {
    for (const ruim of [
      itens(), itens({ servico_id: servicoB }), itens({ servico_id: corte }, { servico_id: corte }),
      itens({ servico_id: barba, variacao_id: longo }), itens({ servico_id: barba, adicionais: [adicional] }), '{"a":1}',
    ]) {
      expect(await reservar(ruim, `${dia(7)}T09:00`)).toMatchObject({ ok: false });
    }
  });

  it("chamada antiga, sem lista, continua funcionando", async () => {
    const r = await reservar(null, `${dia(8)}T09:00`);
    expect(r).toMatchObject({ ok: true });
    expect(Number(r.total)).toBe(50);
    const [p] = await como("authenticated", A, "SELECT painel_criar_agendamento($1,$2,$3,NULL,$4,'Balcão','',false,'confirmado') r", [loja, ana, corte, `${dia(9)}T09:00`]);
    expect(p.r.ok).toBe(true);
  });

  it("faturamento é dividido entre os serviços reservados", async () => {
    await q("UPDATE agendamentos SET status='concluido' WHERE resumo LIKE 'Corte (Cabelo longo)%'");
    await q("UPDATE planos_limites SET relatorios=true");
    const [f] = await como("authenticated", A, "SELECT fin_relatorio($1,$2,$3) r", [loja, dia(0), dia(20)]);
    expect(Object.fromEntries(f.r.por_servico.map((s: any) => [s.nome, Number(s.faturamento)]))).toEqual({
      "Corte (Cabelo longo)": 80, Sobrancelha: 20, Barba: 35,
    });
  });
});
