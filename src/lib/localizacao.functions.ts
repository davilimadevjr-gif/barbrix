import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Uma consulta explícita por salvamento; nunca expõe um proxy público ou coordenadas persistentes. */
export const resolverLocalizacao = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ endereco: z.string().trim().min(8, "Informe rua, número e cidade.").max(300) }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: b, error } = await context.supabase.from("barbearias").select("id,google_place_id,localizacao_endereco").eq("owner_id", context.userId).order("created_at").limit(1).maybeSingle();
    if (error || !b) throw new Error("Estabelecimento não encontrado ou sem permissão.");
    if (b.google_place_id && b.localizacao_endereco === data.endereco) return { placeId: b.google_place_id, endereco: data.endereco };
    const key = process.env["GOOGLE_MAPS_API_KEY"];
    const auth = process.env["LOVABLE_API_KEY"];
    if (!key || !auth) throw new Error("Conecte o Google Maps para localizar o endereço.");
    const r = await fetch("https://connector-gateway.lovable.dev/google_maps/places/v1/places:searchText", {
      method: "POST", headers: { Authorization: `Bearer ${auth}`, "X-Connection-Api-Key": key, "Content-Type": "application/json", "X-Goog-FieldMask": "places.id" },
      body: JSON.stringify({ textQuery: data.endereco, languageCode: "pt-BR", regionCode: "BR", pageSize: 1 }),
    });
    if (!r.ok) {
      const body = await r.text();
      console.error(`Google Maps [${r.status}]: ${body}`);
      if (r.status === 403) {
        let reason = "";
        try { reason = JSON.parse(body)?.error?.details?.find((d: { reason?: string }) => d.reason)?.reason ?? ""; } catch { /* corpo não JSON */ }
        if (reason === "API_KEY_HTTP_REFERRER_BLOCKED") throw new Error("A chave de servidor do Google Maps está restrita a sites. No Google Cloud, ajuste somente a chave de servidor para Nenhuma ou Endereços IP.");
        if (reason === "API_KEY_SERVICE_BLOCKED") throw new Error("Autorize Places API (New) na chave de servidor do Google Cloud.");
        throw new Error("Google Maps recusou a consulta (403). Verifique as permissões da conexão.");
      }
      throw new Error(`Google Maps indisponível (${r.status}). Seu endereço pode ser salvo sem confirmar o mapa.`);
    }
    const result = await r.json() as { places?: { id?: string }[] };
    const placeId = result.places?.[0]?.id;
    if (!placeId) throw new Error("Endereço não encontrado. Informe rua, número, bairro, cidade e CEP.");
    return { placeId, endereco: data.endereco };
  });