import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

const chave = (slug: string) => `operah-agendamento-${slug}`;
export function guardarTokenCliente(slug: string, token: string) {
  try { if (token) localStorage.setItem(chave(slug), token); } catch { /* sem armazenamento */ }
}
export function lerTokenCliente(slug: string) {
  try { return localStorage.getItem(chave(slug)); } catch { return null; }
}

/** Reduz e corta em quadrado (até 512px) no próprio aparelho; devolve webp em base64. */
export async function prepararFoto(arquivo: File): Promise<{ tipo: string; base64: string; previa: string }> {
  if (!/^image\/(jpeg|png|webp)$/.test(arquivo.type)) throw new Error("Use uma foto JPG, PNG ou WebP.");
  if (arquivo.size > 15 * 1024 * 1024) throw new Error("Foto muito grande.");
  const bmp = await createImageBitmap(arquivo);
  const lado = Math.min(bmp.width, bmp.height);
  const alvo = Math.min(512, lado);
  const c = document.createElement("canvas");
  c.width = alvo; c.height = alvo;
  c.getContext("2d")!.drawImage(bmp, (bmp.width - lado) / 2, (bmp.height - lado) / 2, lado, lado, 0, 0, alvo, alvo);
  const previa = c.toDataURL("image/webp", 0.85);
  const tipo = previa.startsWith("data:image/webp") ? "image/webp" : "image/png";
  return { tipo, base64: previa.split(",")[1] ?? "", previa };
}

/** Links temporários das fotos para o painel (só a equipe consegue gerar). */
export function useFotosClientes(caminhos: (string | null | undefined)[]) {
  const lista = [...new Set(caminhos.filter((c): c is string => !!c))].sort();
  return useQuery({
    queryKey: ["fotos-clientes", lista],
    enabled: lista.length > 0,
    staleTime: 50 * 60 * 1000,
    queryFn: async () => {
      const { data } = await supabase.storage.from("clientes-fotos").createSignedUrls(lista, 3600);
      return new Map((data ?? []).filter((d) => d.signedUrl && d.path).map((d) => [d.path!, d.signedUrl as string] as [string, string]));
    },
  }).data ?? new Map<string, string>();
}

import { createContext } from "react";
export const FotosCtx = createContext<Map<string, string>>(new Map());
