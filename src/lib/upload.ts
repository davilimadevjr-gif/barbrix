import { supabase } from "@/integrations/supabase/client";

const DEZ_ANOS = 60 * 60 * 24 * 365 * 10;

/** Envia um arquivo para o armazenamento e devolve um link utilizável na página pública. */
export async function enviarFoto(arquivo: File, pasta: string) {
  const ext = (arquivo.name.split(".").pop() || "jpg").toLowerCase();
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) throw new Error("Entre na sua conta para enviar fotos");
  const caminho = `${u.user.id}/${pasta}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("midia").upload(caminho, arquivo, {
    cacheControl: "31536000",
    upsert: true,
  });
  if (error) throw error;
  const { data, error: erroLink } = await supabase.storage
    .from("midia")
    .createSignedUrl(caminho, DEZ_ANOS);
  if (erroLink || !data) throw erroLink ?? new Error("Não foi possível gerar o link da foto");
  return data.signedUrl;
}
