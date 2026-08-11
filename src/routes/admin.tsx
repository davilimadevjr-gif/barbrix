import { createFileRoute, Link } from "@tanstack/react-router";
import { Building2 } from "lucide-react";
import { barbearias, brl } from "@/lib/mock-data";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "Super Admin — Barbrix" },
      { name: "description", content: "Visão interna das barbearias assinantes do Barbrix." },
      { property: "og:title", content: "Super Admin — Barbrix" },
      { property: "og:description", content: "Visão interna das barbearias assinantes." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Admin,
});

function Admin() {
  return (
    <div className="min-h-screen bg-background px-5 py-10 font-sans">
      <div className="mx-auto max-w-4xl">
        <h1 className="font-display text-2xl font-bold tracking-tight">Super Admin (esboço)</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {barbearias.length} barbearias assinantes · MRR estimado {brl(barbearias.length * 50)}
        </p>
        <div className="mt-7 space-y-3">
          {barbearias.map((b) => (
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