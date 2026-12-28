import { describe, expect, it } from "vitest";
import { assinar, criarSessao, lerSessao } from "../src/lib/sessao-cliente";

const segredo = "s".repeat(40);
const dados = { slug: "loja-a", telefone: "85988887777" };

describe("sessão do cliente", () => {
  it("volta os dados e expira em 30 dias", async () => {
    const t = await criarSessao(segredo, dados, 0);
    expect(await lerSessao(segredo, t, 1000)).toEqual(dados);
    expect(await lerSessao(segredo, t, 31 * 86_400_000)).toBeNull();
  });
  it("recusa adulteração, outro segredo e assinatura de outra finalidade", async () => {
    const t = await criarSessao(segredo, dados);
    expect(await lerSessao(segredo, t.replace("85988887777", "85911112222"))).toBeNull();
    expect(await lerSessao("o".repeat(40), t)).toBeNull();
    const corpo = t.split("~")[0]!;
    expect(await lerSessao(segredo, `${corpo}~${await assinar(segredo, "codigo", corpo)}`)).toBeNull();
    expect(await lerSessao(segredo, "lixo")).toBeNull();
  });
});
