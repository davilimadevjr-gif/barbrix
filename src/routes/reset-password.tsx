import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Scissors } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Criar nova senha — Barbrix" },
      { name: "description", content: "Defina uma nova senha para acessar o painel da sua barbearia." },
      { property: "og:title", content: "Criar nova senha — Barbrix" },
      { property: "og:description", content: "Defina uma nova senha para sua conta Barbrix." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: NovaSenha,
});

function NovaSenha() {
  const navigate = useNavigate();
  const [pronto, setPronto] = useState(false);
  const [senha, setSenha] = useState("");
  const [confirma, setConfirma] = useState("");
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((evento, sessao) => {
      if (evento === "PASSWORD_RECOVERY" || sessao) setPronto(true);
    });
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) setPronto(true);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (senha.length < 8) {
      toast.error("A senha precisa ter pelo menos 8 caracteres.");
      return;
    }
    if (senha !== confirma) {
      toast.error("As senhas não são iguais.");
      return;
    }
    setEnviando(true);
    const { error } = await supabase.auth.updateUser({ password: senha });
    setEnviando(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Senha alterada! Você já está conectado.");
    navigate({ to: "/painel", replace: true });
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-5 py-12 font-sans">
      <div className="w-full max-w-md">
        <Link to="/" className="mb-6 flex items-center justify-center gap-2 font-display font-bold">
          <Scissors className="h-4 w-4" /> Barbrix
        </Link>
        <div className="rounded-3xl border border-border bg-card p-7 shadow-[var(--shadow-soft)]">
          <h1 className="font-display text-2xl font-bold tracking-tight">Criar nova senha</h1>
          {!pronto ? (
            <p className="mt-3 text-sm text-muted-foreground">
              Abra esta página pelo link enviado ao seu e-mail. Se o link expirou,{" "}
              <Link to="/auth" search={{ modo: "esqueci" }} className="underline">peça um novo</Link>.
            </p>
          ) : (
            <form onSubmit={salvar} className="mt-5 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="nova">Nova senha</Label>
                <Input id="nova" type="password" autoComplete="new-password" minLength={8}
                  value={senha} onChange={(e) => setSenha(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="confirma">Repita a nova senha</Label>
                <Input id="confirma" type="password" autoComplete="new-password" minLength={8}
                  value={confirma} onChange={(e) => setConfirma(e.target.value)} required />
              </div>
              <p className="text-xs text-muted-foreground">Mínimo de 8 caracteres.</p>
              <Button type="submit" className="w-full rounded-full" disabled={enviando}>
                Salvar nova senha
              </Button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
