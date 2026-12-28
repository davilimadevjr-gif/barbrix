import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CaptchaInvisivel, type CaptchaRef } from "@/components/captcha-invisivel";
import { entrarListaEspera } from "@/lib/divulgacao.functions";

/** Aparece no dia sem horário livre. */
export function ListaEspera({ slug, servicoId, barbeiroId, data, siteKey }: { slug: string; servicoId: string; barbeiroId: string | null; data: string; siteKey: string }) {
  const [aberto, setAberto] = useState(false);
  const [feito, setFeito] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const captcha = useRef<CaptchaRef>(null);

  if (feito) return <p role="status" className="mt-3 text-sm">Pronto. Se abrir um horário neste dia, avisamos no seu WhatsApp.</p>;
  if (!aberto) return <Button variant="outline" className="mt-3 rounded-full" onClick={() => setAberto(true)}>Avisar se abrir vaga</Button>;
  return (
    <form
      className="mx-auto mt-3 max-w-sm space-y-2 text-left"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        setOcupado(true);
        try {
          const r = await entrarListaEspera({
            data: { slug, servico_id: servicoId, barbeiro_id: barbeiroId, data, cliente: String(f.get("nome")), telefone: String(f.get("tel")), captcha: (await captcha.current?.obterToken()) ?? "" },
          });
          if (r.ok) setFeito(true);
          else toast.error(r.erro);
        } catch {
          toast.error("Confira o nome e o WhatsApp.");
        } finally {
          setOcupado(false);
        }
      }}
    >
      <Input name="nome" aria-label="Seu nome para a lista" placeholder="Seu nome" autoComplete="name" required minLength={2} />
      <Input name="tel" aria-label="WhatsApp para o aviso" placeholder="WhatsApp com DDD" type="tel" autoComplete="tel" required minLength={10} />
      <Button type="submit" className="w-full rounded-full" disabled={ocupado}>{ocupado ? "Aguarde…" : "Entrar na lista"}</Button>
      <p className="text-xs text-muted-foreground">A vaga não fica reservada: quem marcar primeiro fica com ela.</p>
      <CaptchaInvisivel ref={captcha} siteKey={siteKey} />
    </form>
  );
}
