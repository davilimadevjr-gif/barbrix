/* eslint-disable @typescript-eslint/no-explicit-any -- linhas de SQL sem tipo, só em teste */
import { beforeAll, describe, expect, it } from "vitest";
import { criarBanco } from "./banco-memoria";

const A = "00000000-0000-4000-8000-00000000000a";
let db: Awaited<ReturnType<typeof criarBanco>>;
let loja = "";
const q = async <T = any>(sql: string, p?: unknown[]) => (await db.query<T>(sql, p)).rows as T[];
const pedir = async (tel: string, hash = "h1", ip = "ip1") => (await q("SELECT solicitar_codigo_cliente('loja-a',$1,$2,$3) r", [tel, hash, ip]))[0].r;
const confirmar = async (tel: string, hash: string) => (await q("SELECT confirmar_codigo_cliente('loja-a',$1,$2) r", [tel, hash]))[0].r as boolean;
const envelhecer = () => q("UPDATE cliente_codigos SET created_at = created_at - interval '2 minutes'");

beforeAll(async () => {
  db = await criarBanco();
  await db.exec(`INSERT INTO auth.users(id,email) VALUES ('${A}','a@exemplo.test')`);
  loja = (await q(`INSERT INTO barbearias(owner_id,nome,slug,logo,whatsapp,endereco,descricao,galeria) VALUES ($1,'Loja','loja-a','XX','85999990000','','Desde 2010','{https://exemplo.test/1.jpg}') RETURNING id`, [A]))[0].id;
  await q("INSERT INTO clientes(barbearia_id,nome,whatsapp) VALUES ($1,'Cliente','85988887777')", [loja]);
}, 180_000);

describe("código de acesso do cliente", () => {
  it("só envia para quem é cliente, sem revelar isso na recusa", async () => {
    expect(await pedir("85988887777")).toMatchObject({ ok: true, enviar: true });
    expect(await pedir("85911112222")).toMatchObject({ ok: true, enviar: false });
    // Segundo pedido em seguida é barrado igual para os dois.
    expect(await pedir("85988887777")).toMatchObject({ ok: false, codigo: "limite" });
    expect(await pedir("85911112222")).toMatchObject({ ok: false, codigo: "limite" });
    expect(await confirmar("85911112222", "h1")).toBe(false);
  });

  it("vale uma vez e trava depois de cinco erros", async () => {
    await envelhecer();
    await pedir("85988887777", "certo");
    expect(await confirmar("(85) 98888-7777", "certo")).toBe(true);
    expect(await confirmar("85988887777", "certo")).toBe(false);
    await envelhecer();
    await pedir("85988887777", "outro");
    for (let i = 0; i < 5; i++) expect(await confirmar("85988887777", "chute")).toBe(false);
    expect(await confirmar("85988887777", "outro")).toBe(false);
  });

  it("expira em dez minutos", async () => {
    await envelhecer();
    await pedir("85988887777", "velho", "ip9");
    await q("UPDATE cliente_codigos SET created_at = now() - interval '11 minutes' WHERE codigo_hash='velho'");
    expect(await confirmar("85988887777", "velho")).toBe(false);
  });

  it("ninguém chama as funções nem lê a tabela pelo navegador", async () => {
    for (const papel of ["anon", "authenticated"]) {
      await db.exec(`SET ROLE ${papel}`);
      try {
        await expect(db.query("SELECT reservas_do_cliente('loja-a','85988887777','x')")).rejects.toThrow(/permission denied/);
        await expect(db.query("SELECT solicitar_codigo_cliente('loja-a','85988887777','x','y')")).rejects.toThrow(/permission denied/);
        await expect(db.query("SELECT * FROM cliente_codigos")).rejects.toThrow(/permission denied/);
      } finally {
        await db.exec("RESET ROLE");
      }
    }
  });
});

describe("reservas do cliente e página pública", () => {
  it("lista só as do telefone, com link apenas nas futuras", async () => {
    const barbeiro = (await q("INSERT INTO barbeiros(barbearia_id,nome,foto) VALUES ($1,'Ana','') RETURNING id", [loja]))[0].id;
    const servico = (await q("INSERT INTO servicos(barbearia_id,nome,categoria,duracao,preco) VALUES ($1,'Corte','Cabelo',30,50) RETURNING id", [loja]))[0].id;
    const marcar = (quando: string, status: string, tel: string) =>
      q("INSERT INTO agendamentos(barbearia_id,cliente,cliente_whatsapp,barbeiro_id,servico_id,data_hora,status,total,lido) VALUES ($1,'C',$2,$3,$4,$5,$6,50,true)", [loja, tel, barbeiro, servico, quando, status]);
    await marcar("2026-01-10T09:00", "concluido", "85988887777");
    await marcar("2027-03-10T09:00", "confirmado", "85988887777");
    await marcar("2027-03-10T10:00", "confirmado", "85911112222");
    const r = (await q("SELECT reservas_do_cliente('loja-a','85988887777',$1) r", ["s".repeat(40)]))[0].r as any[];
    expect(r.map((x) => [x.servico, x.status, !!x.token])).toEqual([["Corte", "confirmado", true], ["Corte", "concluido", false]]);
    expect(JSON.stringify(r)).not.toContain("85911112222");
  });

  it("catálogo público traz descrição e galeria", async () => {
    const c = (await q("SELECT catalogo_publico('loja-a') c"))[0].c;
    expect(c.barbearia).toMatchObject({ descricao: "Desde 2010", galeria: ["https://exemplo.test/1.jpg"] });
  });
});
