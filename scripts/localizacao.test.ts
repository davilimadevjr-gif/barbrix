import { test, expect } from "bun:test";
import { linksLocalizacao } from "../src/lib/localizacao";

test("Google Maps usa endereço e identificação exata do local", () => {
  const u = new URL(linksLocalizacao("Rua São João, 123, Fortaleza", "ChIJ123").google);
  expect(u.searchParams.get("destination")).toBe("Rua São João, 123, Fortaleza");
  expect(u.searchParams.get("destination_place_id")).toBe("ChIJ123");
});
test("Waze recebe endereço digitado, sem coordenadas derivadas do Google", () => {
  const u = new URL(linksLocalizacao("Rua São João, 123, Fortaleza", "ChIJ123").waze);
  expect(u.searchParams.get("q")).toBe("Rua São João, 123, Fortaleza");
  expect(u.searchParams.get("navigate")).toBe("yes");
});
test("rotas respeitam caminhada e transporte público", () => {
  expect(new URL(linksLocalizacao("Fortaleza", null, "walking").google).searchParams.get("travelmode")).toBe("walking");
  expect(new URL(linksLocalizacao("Fortaleza", null, "transit").apple).searchParams.get("dirflg")).toBe("r");
});