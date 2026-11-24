import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Building2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSessao } from "@/lib/auth";
import { brl } from "@/lib/tipos";

export const Route = createFileRoute("/admin")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Super Admin — Barbrix" },
      { name: "description", content: "Visão interna dos estabelecimentos assinantes do Barbrix." },
      { property: "og:title", content: "Super Admin — Barbrix" },
      { property: "og:description", content: "Visão interna dos estabelecimentos assinantes." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Admin,
});

function Admin() {
  const navigate = useNavigate();
  const { user, carregando } = useSessao();

  useEffect(() => {
    if (!carregando && !user) {
      navigate({ to: "/auth", search: { modo: undefined }, replace: true });
    }
  }, [carregando, user, navigate]);

  const { data: ehAdmin, isPending: verificando } = useQuery({
    queryKey: ["admin", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user!.id)
        .eq("role", "admin")
        .maybeSingle();
      return !!data;
    },
  });

  const { data: lista = [] } = useQuery({
    queryKey: ["admin-barbearias"],
    enabled: ehAdmin === true,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("barbearias")
        .select("id, nome, slug, plano")
        .order("created_at");
      if (error) throw error;
      return data;
    },
  });

  if (carregando || !user || verificando) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background font-sans text-sm text-muted-foreground">
        Carregando…
      </div>
    );
  }

  if (!ehAdmin) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background px-6 text-center font-sans">
        <h1 className="font-display text-xl font-bold">Acesso restrito</h1>
        <p className="text-sm text-muted-foreground">
          Esta área é só da equipe Barbrix.
        </p>
        <Link to="/painel" className="text-sm underline">
          Voltar ao meu painel
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background px-5 py-10 font-sans">
      <div className="mx-auto max-w-4xl">
        <h1 className="font-display text-2xl font-bold tracking-tight">Super Admin</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {lista.length} barbearias assinantes · MRR estimado {brl(lista.length * 50)}
        </p>
        <div className="mt-7 space-y-3">
          {lista.map((b) => (
            <Link
              key={b.id}
              to="/b/$slug"
              params={{ slug: b.slug }}
              className="flex items-center gap-4 rounded-2xl border border-border bg-card p-5 hover:bg-muted/50"
            >
              <Building2 className="h-5 w-5 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <p className="font-medium">{b.nome}</p>
                <p className="truncate text-xs text-muted-foreground">/b/{b.slug}</p>
              </div>
              <span className="text-sm capitalize text-muted-foreground">{b.plano}</span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
