import { expect, test } from "vitest";
import { cifrar, decifrar } from "../src/lib/chave-ia.server";

test("a chave da OpenAI vai e volta cifrada, e adulteração ou outro segredo não abre", () => {
  process.env["SUPABASE_SERVICE_ROLE_KEY"] = "segredo-a";
  const c = cifrar("sk-teste-123");
  expect(Buffer.from(c, "base64").toString("latin1")).not.toContain("sk-teste");
  expect(cifrar("sk-teste-123")).not.toBe(c);
  expect(decifrar(c)).toBe("sk-teste-123");
  const b = Buffer.from(c, "base64");
  b[b.length - 1]! ^= 1;
  expect(() => decifrar(b.toString("base64"))).toThrow();
  process.env["SUPABASE_SERVICE_ROLE_KEY"] = "segredo-b";
  expect(() => decifrar(c)).toThrow();
});
