import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, CircleAlert, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { lerProvedorIA, salvarProvedorIA } from "@/lib/admin.functions";

export function ProvedorIA() {
  const qc = useQueryClient();
  const ler = useServerFn(lerProvedorIA);
  const salvar = useServerFn(salvarProvedorIA);
  const [enviando, setEnviando] = useState(false);
  const { data, isError } = useQuery({ queryKey: ["admin-provedor-ia"], queryFn: () => ler() });

  const enviar = async (chave: string | null) => {
    setEnviando(true);
    try {
      const r = await salvar({ data: { chave } });
      if (!r.ok) { toast.error(r.erro); return false; }
      if (r.aviso) toast.warning(r.aviso); else toast.success(chave ? "Chave testada e salva." : "Chave removida.");
      await qc.invalidateQueries({ queryKey: ["admin-provedor-ia"] });
      return true;
    } catch {
      toast.error("Não foi possível salvar. Confira se a chave começa com sk- e foi copiada inteira.");
      return false;
    } finally { setEnviando(false); }
  };
  const aoEnviar = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (await enviar(String(new FormData(form).get("chave")).trim())) form.reset();
  };

  const p = data?.provedor;
  return (
    <section className="space-y-4 rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-soft)] sm:p-5">
      <div>
        <h2 className="font-display text-lg font-semibold">Provedor de IA</h2>
        <p className="text-sm text-muted-foreground">OpenAI{data && `, modelo ${data.modelo}`}. Uma chave atende todos os clientes.</p>
      </div>
      {isError ? <p role="alert" className="text-sm text-destructive">Não foi possível consultar a chave.</p> : data && (
        <p className="flex items-center gap-2 text-sm">
          {p || data.doServidor ? <CheckCircle2 className="h-4 w-4 shrink-0 text-success" /> : <CircleAlert className="h-4 w-4 shrink-0 text-destructive" />}
          {p ? `Chave cadastrada, final ${p.final}, em ${new Date(p.atualizado_em).toLocaleDateString("pt-BR")}.`
            : data.doServidor ? "Usando a chave configurada no servidor." : "Nenhuma chave cadastrada: a IA não responde."}
        </p>
      )}
      <form onSubmit={aoEnviar} className="flex flex-wrap items-end gap-3">
        <label className="min-w-0 flex-1 basis-64 text-sm font-medium">
          <span className="mb-1.5 block">{p ? "Trocar a chave" : "Chave da OpenAI"}</span>
          <Input name="chave" type="password" autoComplete="off" spellCheck={false} required placeholder="sk-..." />
        </label>
        <Button type="submit" disabled={enviando}>{enviando && <Loader2 className="animate-spin" />}{enviando ? "Testando…" : "Testar e salvar"}</Button>
        {p && <Button type="button" variant="ghost" disabled={enviando} onClick={() => { if (confirm("Remover a chave? A IA para de responder em todos os clientes.")) void enviar(null); }}>Remover</Button>}
      </form>
      <p className="text-xs text-muted-foreground">
        Crie a chave em <a href="https://platform.openai.com/api-keys" target="_blank" rel="noreferrer" className="underline underline-offset-4">platform.openai.com</a>. Ela fica guardada cifrada e não aparece de novo.
      </p>
    </section>
  );
}
