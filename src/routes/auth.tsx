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
  validateSearch: (search: Record<string, unknown>) => ({
    modo:
      search["modo"] === "criar"
        ? ("criar" as const)
        : search["modo"] === "esqueci"
          ? ("esqueci" as const)
          : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Entrar — Barbrix" },
      {
        name: "description",
        content: "Acesse o painel da sua barbearia no Barbrix ou crie sua conta gratuitamente.",
      },
      { property: "og:title", content: "Entrar — Barbrix" },
      { property: "og:description", content: "Acesse o painel da sua barbearia." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Auth,
});

function Auth() {
  const navigate = useNavigate();
  const { modo: modoBusca } = Route.useSearch();
  const modo: "entrar" | "criar" | "esqueci" = modoBusca ?? "entrar";
  const [aceite, setAceite] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [enviando, setEnviando] = useState(false);
  

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/painel", replace: true });
    });
  }, [navigate]);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (modo === "criar" && !aceite) {
      toast.error("Para criar a conta, aceite os Termos de Uso e a Política de Privacidade.");
      return;
    }
    if (modo !== "esqueci" && modo === "criar" && senha.length < 8) {
      toast.error("A senha precisa ter pelo menos 8 caracteres.");
      return;
    }
    setEnviando(true);
    try {
      if (modo === "esqueci") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setAviso(`Se existir uma conta com ${email}, enviamos um link para criar uma nova senha.`);
      } else if (modo === "criar") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password: senha,
          options: {
            emailRedirectTo: window.location.origin + "/painel",
            data: { nome, aceite_termos_em: new Date().toISOString(), versao_termos: "2026-11" },
          },
        });
        if (error) throw error;
        if (!data.session) {
          setAviso(`Enviamos um link de confirmação para ${email}. Abra o e-mail para ativar sua conta.`);
          return;
        }
        await navigate({ to: "/painel", replace: true });
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password: senha });
        if (error) throw error;
        if (!data.session) throw new Error("Não foi possível iniciar sua sessão.");
        await navigate({ to: "/painel", replace: true });
      }
    } catch (err) {
      const mensagem = err instanceof Error ? err.message : "";
      if (mensagem.toLowerCase().includes("invalid login credentials")) {
        toast.error("E-mail ou senha incorretos. Se sua conta é do Google, use o botão do Google.");
      } else if (mensagem.toLowerCase().includes("email not confirmed")) {
        toast.error("Confirme seu e-mail antes de entrar.");
      } else {
        toast.error(mensagem || "Não foi possível continuar");
      }
    } finally {
      setEnviando(false);
    }
  };

  const google = async () => {
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: `${window.location.origin}/auth`,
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
          {aviso ? (
            <div className="text-center">
              <h1 className="font-display text-2xl font-bold tracking-tight">Confira seu e-mail</h1>
              <p className="mt-3 text-sm text-muted-foreground">{aviso}</p>
              <Button
                variant="outline"
                className="mt-6 rounded-full"
                onClick={() => {
                  setAviso(null);
                  navigate({ to: "/auth", search: { modo: undefined }, replace: true });
                }}
              >
                Voltar para entrar
              </Button>
            </div>
          ) : (
            <>
              <h1 className="font-display text-2xl font-bold tracking-tight">
                {modo === "entrar" ? "Entrar no painel" : modo === "criar" ? "Criar minha conta" : "Esqueci minha senha"}
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {modo === "entrar"
                  ? "Acesse a agenda, a equipe e a loja da sua barbearia."
                  : modo === "criar"
                    ? "Leva menos de um minuto para começar."
                    : "Informe seu e-mail e enviaremos um link para criar uma nova senha."}
              </p>

              {modo !== "esqueci" && (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    className="mt-6 w-full rounded-full"
                    onClick={google}
                    disabled={modo === "criar" && !aceite}
                  >
                    Continuar com Google
                  </Button>
                  <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
                    <span className="h-px flex-1 bg-border" /> ou <span className="h-px flex-1 bg-border" />
                  </div>
                </>
              )}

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
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
                {modo !== "esqueci" && (
                <div className="space-y-1.5">
                    <Label htmlFor="senha">Senha</Label>
                    <Input
                      id="senha"
                      type="password"
                      autoComplete={modo === "entrar" ? "current-password" : "new-password"}
                      minLength={modo === "criar" ? 8 : 6}
                      value={senha}
                      onChange={(e) => setSenha(e.target.value)}
                      required
                    />
                  </div>
                )}
                {modo === "entrar" && (
                  <button
                    type="button"
                    className="text-sm text-muted-foreground underline"
                    onClick={() => navigate({ to: "/auth", search: { modo: "esqueci" }, replace: true })}
                  >
                    Esqueci minha senha
                  </button>
                )}
                {modo === "criar" && (
                  <p className="text-xs text-muted-foreground">Mínimo de 8 caracteres.</p>
                )}
                {modo === "criar" && (
                  <label className="flex items-start gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={aceite}
                      onChange={(e) => setAceite(e.target.checked)}
                    />
                    <span>
                      Li e aceito os{" "}
                      <Link to="/termos" target="_blank" className="underline">Termos de Uso</Link> e a{" "}
                      <Link to="/privacidade" target="_blank" className="underline">Política de Privacidade</Link>.
                    </span>
                  </label>
                )}
                <Button type="submit" className="w-full rounded-full" disabled={enviando}>
                  {modo === "entrar" ? "Entrar" : modo === "criar" ? "Criar conta" : "Enviar link"}
                </Button>
              </form>

              <button
                type="button"
                onClick={() =>
                  navigate({
                    to: "/auth",
                    search: { modo: modo === "entrar" ? ("criar" as const) : undefined },
                    replace: true,
                  })
                }
                className="mt-5 w-full text-center text-sm text-muted-foreground hover:text-foreground"
              >
                {modo === "entrar" ? "Não tem conta? Criar agora" : "Já tem conta? Entrar"}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
