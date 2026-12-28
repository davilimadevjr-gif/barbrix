/* eslint-disable @typescript-eslint/no-explicit-any -- linhas de SQL sem tipo, só em teste */
import { beforeAll, describe, expect, it } from "vitest";
import { criarBanco } from "./banco-memoria";

const DONO = "00000000-0000-4000-8000-00000000000a";
const OUTRO = "00000000-0000-4000-8000-00000000000b";
const ANA = "00000000-0000-4000-8000-00000000000c";
let db: Awaited<ReturnType<typeof criarBanco>>;
let loja = "", ana = "", bia = "", corte = "", barba = "", agAna = "", agBia = "";

const q = async <T = any>(sql: string, p?: unknown[]) => (await db.query<T>(sql, p)).rows as T[];
/** Executa como o navegador faria: papel authenticated, com RLS. */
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
const marcar = async (barbeiro: string, quando: string, total: number, cliente = "Cliente") =>
  (await q(
    "INSERT INTO agendamentos(barbearia_id,cliente,cliente_whatsapp,barbeiro_id,servico_id,data_hora,status,total,lido) VALUES ($1,$2,'85988887777',$3,$4,$5,'confirmado',$6,true) RETURNING id",
    [loja, cliente, barbeiro, corte, quando, total],
  ))[0].id as string;
const ontem = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
const mes = `${ontem.slice(0, 7)}-01`;

beforeAll(async () => {
  db = await criarBanco();
  await db.exec(`INSERT INTO auth.users(id,email) VALUES ('${DONO}','dono@exemplo.test'),('${OUTRO}','outro@exemplo.test'),('${ANA}','ana@exemplo.test')`);
  loja = (await q("INSERT INTO barbearias(owner_id,nome,slug,logo,whatsapp,endereco) VALUES ($1,'Loja','loja-a','XX','85999990000','') RETURNING id", [DONO]))[0].id;
  await q("INSERT INTO assinaturas(barbearia_id,plano,status,current_period_end) VALUES ($1,'pro','active',now()+interval '30 days') ON CONFLICT (barbearia_id) DO UPDATE SET plano='pro',status='active',current_period_end=now()+interval '30 days'", [loja]).catch(() => {});
  const prof = async (nome: string) => (await q("INSERT INTO barbeiros(barbearia_id,nome,foto,comissao_percentual) VALUES ($1,$2,'',40) RETURNING id", [loja, nome]))[0].id as string;
  ana = await prof("Ana");
  bia = await prof("Bia");
  const servico = async (nome: string, preco: number) => (await q("INSERT INTO servicos(barbearia_id,nome,categoria,duracao,preco) VALUES ($1,$2,'Cabelo',30,$3) RETURNING id", [loja, nome, preco]))[0].id as string;
  corte = await servico("Corte", 60);
  barba = await servico("Barba", 40);
  agAna = await marcar(ana, `${ontem}T09:00`, 100, "Cliente da Ana");
  agBia = await marcar(bia, `${ontem}T10:00`, 60, "Cliente da Bia");
}, 180_000);

let codigo = "";

describe("convite e permissões", () => {
  it("só o dono convida; o link vale uma vez e o dono não o usa", async () => {
    expect(await rpc(OUTRO, "equipe_convidar($1)", [ana])).toMatchObject({ ok: false });
    codigo = (await rpc(DONO, "equipe_convidar($1)", [ana])).codigo;
    expect(codigo).toMatch(/^[0-9a-f]{48}$/);
    expect(await rpc(DONO, "equipe_aceitar($1)", [codigo])).toMatchObject({ ok: false });
    expect(await rpc(ANA, "equipe_aceitar($1)", [codigo])).toEqual({ ok: true });
    expect(await rpc(OUTRO, "equipe_aceitar($1)", [codigo])).toMatchObject({ ok: false });
    expect(await rpc(ANA, "equipe_meus_acessos()")).toMatchObject([{ profissional: "Ana", ver_ganhos: true, ver_agenda_equipe: false }]);
  });

  it("profissional não lê tabela nenhuma nem altera o próprio acesso", async () => {
    await como(ANA, async () => {
      for (const t of ["agendamentos", "clientes", "barbeiros", "comissao_servicos", "metas"]) expect(await q(`SELECT * FROM ${t}`), t).toHaveLength(0);
      await expect(q("SELECT user_id FROM equipe_acessos")).rejects.toThrow(/permission denied/);
      await expect(q("UPDATE equipe_acessos SET ver_contato_cliente = true")).rejects.toThrow(/permission denied/);
    });
    expect(await rpc(ANA, "equipe_permissoes($1,true,true,true,true)", [ana])).toMatchObject({ ok: false });
    expect(await rpc(ANA, "metas_da_equipe($1,$2)", [loja, mes])).toBeNull();
  });

  it("agenda mostra só o permitido", async () => {
    let dia = await rpc(ANA, "equipe_agenda($1,$2)", [ana, ontem]);
    expect(dia).toHaveLength(1);
    expect(dia[0]).toMatchObject({ cliente: "Cliente da Ana", whatsapp: null });
    await rpc(DONO, "equipe_permissoes($1,true,true,true,true)", [ana]);
    dia = await rpc(ANA, "equipe_agenda($1,$2)", [ana, ontem]);
    expect(dia).toHaveLength(2);
    expect(dia[0].whatsapp).toBeTruthy();
    expect(dia[1]).toMatchObject({ meu: false, profissional: "Bia", cliente: null, whatsapp: null, servico: null, total: null, id: null });
    expect(await rpc(ANA, "equipe_agenda($1,$2)", [bia, ontem])).toBeNull();
    expect(await rpc(OUTRO, "equipe_agenda($1,$2)", [ana, ontem])).toBeNull();
  });
});

describe("status, comissão por serviço e metas", () => {
  it("usa o percentual do serviço, ponderado pelos itens", async () => {
    await como(DONO, async () => {
      await q("INSERT INTO comissao_servicos(barbearia_id,servico_id,percentual) VALUES ($1,$2,30),($1,$3,50)", [loja, corte, barba]);
      await q("INSERT INTO comissao_servicos(barbearia_id,servico_id,barbeiro_id,percentual) VALUES ($1,$2,$3,60)", [loja, corte, ana]);
    });
    for (const [ordem, s, preco] of [[1, corte, 60], [2, barba, 40]] as const)
      await q("INSERT INTO agendamento_itens(barbearia_id,agendamento_id,ordem,tipo,servico_id,nome,duracao,preco) VALUES ($1,$2,$3,'servico',$4,'x',30,$5)", [loja, agAna, ordem, s, preco]);
    expect(await rpc(ANA, "equipe_atualizar_status($1,$2,'concluido','pix')", [ana, agBia])).toMatchObject({ ok: false });
    expect(await rpc(ANA, "equipe_atualizar_status($1,$2,'concluido')", [ana, agAna])).toEqual({ ok: true });
    expect((await q("SELECT comissao_valor FROM agendamentos WHERE id=$1", [agAna]))[0].comissao_valor).toBeNull();
    expect(await rpc(ANA, "equipe_atualizar_status($1,$2,'concluido','pix')", [ana, agAna])).toEqual({ ok: true });
    // 60 × 60% + 40 × 50% = 56 sobre 100.
    expect(Number((await q("SELECT comissao_valor FROM agendamentos WHERE id=$1", [agAna]))[0].comissao_valor)).toBe(56);
    // Depois de concluído, o profissional não desfaz.
    expect(await rpc(ANA, "equipe_atualizar_status($1,$2,'cancelado')", [ana, agAna])).toMatchObject({ ok: false });
  });

  it("sem exceção vale o serviço; sem serviço, o profissional", async () => {
    await q("UPDATE agendamentos SET status='concluido', forma_pagamento='pix' WHERE id=$1", [agBia]);
    expect(Number((await q("SELECT comissao_percentual FROM agendamentos WHERE id=$1", [agBia]))[0].comissao_percentual)).toBe(30);
    expect(Number((await q("SELECT _percentual_comissao($1, gen_random_uuid()) p", [bia]))[0].p)).toBe(40);
  });

  it("não aceita comissão de outro estabelecimento", async () => {
    await como(OUTRO, async () => {
      await expect(q("INSERT INTO comissao_servicos(barbearia_id,servico_id,percentual) VALUES ($1,$2,90)", [loja, corte])).rejects.toThrow();
    });
  });

  it("concluir atendimento futuro é recusado", async () => {
    const futuro = await marcar(ana, "2027-12-10T09:00", 60);
    expect(await rpc(ANA, "equipe_atualizar_status($1,$2,'concluido','pix')", [ana, futuro])).toMatchObject({ ok: false });
  });

  it("meta continua no mês seguinte e mede o realizado", async () => {
    await como(DONO, () => q("INSERT INTO metas(barbeiro_id,mes,barbearia_id,faturamento,atendimentos) VALUES ($1,$2,$3,500,10)", [ana, mes, loja]));
    expect(await rpc(ANA, "equipe_meta($1,$2)", [ana, mes])).toMatchObject({ meta_faturamento: 500, meta_atendimentos: 10, faturamento: 100, atendimentos: 1 });
    expect(await rpc(ANA, "equipe_meta($1,'2028-01-01')", [ana])).toMatchObject({ meta_faturamento: 500, faturamento: 0 });
    expect(await rpc(ANA, "equipe_meta($1,$2)", [bia, mes])).toBeNull();
    expect((await rpc(DONO, "metas_da_equipe($1,$2)", [loja, mes])).map((m: any) => m.nome)).toEqual(["Ana", "Bia"]);
  });
});

describe("relatórios e remoção", () => {
  it("esconder os ganhos fecha também os relatórios antigos", async () => {
    const rel = () => rpc(ANA, "comissoes_relatorio($1,$2,$2)", [loja, ontem]);
    expect((await rel()).por_barbeiro.map((b: any) => b.nome)).toEqual(["Ana"]);
    await rpc(DONO, "equipe_permissoes($1,false,false,true,false)", [ana]);
    expect(await rel()).toBeNull();
  });

  it("profissional inativo ou removido perde o acesso", async () => {
    await q("UPDATE barbeiros SET ativo=false WHERE id=$1", [ana]);
    expect(await rpc(ANA, "equipe_meus_acessos()")).toEqual([]);
    expect(await rpc(ANA, "equipe_agenda($1,$2)", [ana, ontem])).toBeNull();
    await q("UPDATE barbeiros SET ativo=true WHERE id=$1", [ana]);
    expect(await rpc(DONO, "equipe_remover($1)", [ana])).toEqual({ ok: true });
    expect(await rpc(ANA, "equipe_meus_acessos()")).toEqual([]);
    expect((await q("SELECT user_id FROM barbeiros WHERE id=$1", [ana]))[0].user_id).toBeNull();
  });
});

describe("exclusão", () => {
  it("excluir o profissional leva junto acesso, metas e comissões", async () => {
    const novo = (await q("INSERT INTO barbeiros(barbearia_id,nome,foto) VALUES ($1,'Caio','') RETURNING id", [loja]))[0].id;
    await rpc(DONO, "equipe_convidar($1)", [novo]);
    await como(DONO, () => q("INSERT INTO metas(barbeiro_id,mes,barbearia_id,faturamento) VALUES ($1,$2,$3,1)", [novo, mes, loja]));
    await como(DONO, () => q("DELETE FROM barbeiros WHERE id=$1", [novo]));
    expect(await q("SELECT 1 FROM equipe_acessos WHERE barbeiro_id=$1 UNION ALL SELECT 1 FROM metas WHERE barbeiro_id=$1", [novo])).toHaveLength(0);
  });
});
