import { test, expect } from "bun:test";
import { linksLocalizacao, origemPermiteMapa } from "../src/lib/localizacao";

test("mapa permite o endereço oficial e prévias HTTPS sem credenciais", () => {
  expect(origemPermiteMapa("https://barbrix.lovable.app/b/exclusive-studio")).toBe(true);
  expect(origemPermiteMapa("https://id-preview--abc.lovable.app/b/exclusive-studio")).toBe(true);
});
test("mapa não expõe endereço de prévia com chave de acesso", () => {
  expect(origemPermiteMapa("https://project-devserver-accesskey.lovableproject.com/b/teste")).toBe(false);
  expect(origemPermiteMapa("https://user:password@barbrix.lovable.app/")).toBe(false);
});
test("mapa não carrega em origens não autorizadas", () => {
  expect(origemPermiteMapa("http://localhost:8080/b/teste")).toBe(false);
  expect(origemPermiteMapa("https://lovable.app.example.com/")).toBe(false);
  expect(origemPermiteMapa("https://example.com/")).toBe(false);
  expect(origemPermiteMapa("invalid")).toBe(false);
});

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