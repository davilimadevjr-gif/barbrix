import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Scissors } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";

export const Route = createFileRoute("/auth")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Entrar — Barbrix" },
      {
        name: "description",
        content: "Acesse o painel da sua barbearia no Barbrix ou crie sua conta gratuitamente.",
      },
      { property: "og:title", content: "Entrar — Barbrix" },
      { property: "og:description", content: "Acesse o painel da sua barbearia." },
    ],
  }),
  component: Auth,
});

function Auth() {
  const navigate = useNavigate();
  const [modo, setModo] = useState<"entrar" | "criar">("entrar");
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [confirme, setConfirme] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/painel", replace: true });
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      if (s) navigate({ to: "/painel", replace: true });
    });
    return () => sub.subscription.unsubscribe();
  }, [navigate]);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnviando(true);
    try {
      if (modo === "criar") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password: senha,
          options: {
            emailRedirectTo: window.location.origin + "/painel",
            data: { nome },
          },
        });
        if (error) throw error;
        if (!data.session) {
          setConfirme(true);
          return;
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password: senha });
        if (error) throw error;
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível continuar");
    } finally {
      setEnviando(false);
    }
  };

  const google = async () => {
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: window.location.origin + "/painel",
    });
    if (result.error) {
      toast.error("Não foi possível entrar com o Google");
      return;
    }
    if (result.redirected) return;
    navigate({ to: "/painel", replace: true });
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-5 py-12 font-sans">
      <div className="w-full max-w-md">
        <Link to="/" className="mb-6 flex items-center justify-center gap-2 font-display font-bold">
          <Scissors className="h-4 w-4" /> Barbrix
        </Link>

        <div className="rounded-3xl border border-border bg-card p-7 shadow-[var(--shadow-soft)]">
          {confirme ? (
            <div className="text-center">
              <h1 className="font-display text-xl font-bold">Confirme seu e-mail</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Enviamos um link para <strong>{email}</strong>. Abra o e-mail para ativar sua
                conta e entrar no painel.
              </p>
            </div>
          ) : (
            <>
              <h1 className="font-display text-2xl font-bold tracking-tight">
                {modo === "entrar" ? "Entrar no painel" : "Criar minha conta"}
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {modo === "entrar"
                  ? "Acesse a agenda, a equipe e a loja da sua barbearia."
                  : "Leva menos de um minuto para começar."}
              </p>

              <Button
                type="button"
                variant="outline"
                className="mt-6 w-full rounded-full"
                onClick={google}
              >
                Continuar com Google
              </Button>

              <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
                <span className="h-px flex-1 bg-border" /> ou <span className="h-px flex-1 bg-border" />
              </div>

              <form onSubmit={enviar} className="space-y-4">
                {modo === "criar" && (
                  <div className="space-y-1.5">
                    <Label htmlFor="nome">Seu nome</Label>
                    <Input id="nome" value={nome} onChange={(e) => setNome(e.target.value)} required />
                  </div>
                )}
                <div className="space-y-1.5">
                  <Label htmlFor="email">E-mail</Label>
                  <Input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="senha">Senha</Label>
                  <Input
                    id="senha"
                    type="password"
                    minLength={6}
                    value={senha}
                    onChange={(e) => setSenha(e.target.value)}
                    required
                  />
                </div>
                <Button type="submit" className="w-full rounded-full" disabled={enviando}>
                  {modo === "entrar" ? "Entrar" : "Criar conta"}
                </Button>
              </form>

              <button
                type="button"
                onClick={() => setModo(modo === "entrar" ? "criar" : "entrar")}
                className="mt-5 w-full text-center text-sm text-muted-foreground hover:text-foreground"
              >
                {modo === "entrar"
                  ? "Não tem conta? Criar agora"
                  : "Já tem conta? Entrar"}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
