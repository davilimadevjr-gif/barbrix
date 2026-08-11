import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { ImagePlus, Star } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/painel/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useTenant } from "@/lib/tenant";

export const Route = createFileRoute("/painel/personalizacao")({
  head: () => ({
    meta: [
      { title: "Personalização — Barbrix" },
      {
        name: "description",
        content: "Ajuste logo, banner e cor de destaque e veja o resultado ao vivo na página pública.",
      },
      { property: "og:title", content: "Personalização — Barbrix" },
      { property: "og:description", content: "Logo, banner e cor de destaque da barbearia." },
    ],
  }),
  component: Personalizacao,
});

const cores = [
  "oklch(0.74 0.17 55)",
  "oklch(0.66 0.15 250)",
  "oklch(0.68 0.14 155)",
  "oklch(0.62 0.2 20)",
  "oklch(0.55 0.13 300)",
];

function Personalizacao() {
  const { barbearia, barbeiros } = useTenant();
  const [cor, setCor] = useState(barbearia.cor_destaque);
  const [nome, setNome] = useState(barbearia.nome);

  return (
    <div style={{ ["--brand" as string]: cor }}>
      <PageHeader
        titulo="Personalização"
        sub="O que você mudar aqui aparece na sua página pública."
        acao={
          <Button className="rounded-full" onClick={() => toast.success("Personalização salva (mock)")}>
            Salvar alterações
          </Button>
        }
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-6 rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
          <div className="space-y-1.5">
            <Label>Nome exibido</Label>
            <Input value={nome} onChange={(e) => setNome(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Link público</Label>
            <Input defaultValue={`barbrix.com/b/${barbearia.slug}`} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Logo</Label>
              <div className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-border p-6 text-sm text-muted-foreground">
                <ImagePlus className="h-4 w-4" /> Enviar
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Banner</Label>
              <div className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-border p-6 text-sm text-muted-foreground">
                <ImagePlus className="h-4 w-4" /> Enviar
              </div>
            </div>
          </div>
          <div>
            <Label>Cor de destaque</Label>
            <div className="mt-2 flex gap-3">
              {cores.map((c) => (
                <button
                  key={c}
                  aria-label={`Cor ${c}`}
                  onClick={() => setCor(c)}
                  className={`h-9 w-9 rounded-full border-2 ${
                    cor === c ? "border-foreground" : "border-transparent"
                  }`}
                  style={{ background: c }}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-soft)]">
          <p className="mb-3 px-2 text-sm text-muted-foreground">Pré-visualização ao vivo</p>
          <div className="overflow-hidden rounded-2xl border border-border">
            <div className="h-24 w-full" style={{ background: "var(--gradient-brand)" }} />
            <div className="-mt-8 px-5 pb-5">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand font-display text-lg font-bold text-brand-foreground ring-4 ring-card">
                {barbearia.logo}
              </span>
              <h3 className="mt-3 font-display text-xl font-bold">{nome}</h3>
              <p className="text-sm text-muted-foreground">{barbearia.endereco}</p>
              <div className="mt-4 flex gap-3">
                {barbeiros.slice(0, 3).map((b) => (
                  <div key={b.id} className="flex-1 rounded-xl border border-border p-2 text-center">
                    <img
                      src={b.foto}
                      alt={b.nome}
                      loading="lazy"
                      width={48}
                      height={48}
                      className="mx-auto h-12 w-12 rounded-full object-cover"
                    />
                    <p className="mt-1.5 truncate text-xs font-medium">{b.nome}</p>
                    <p className="flex items-center justify-center gap-0.5 text-[11px] text-muted-foreground">
                      <Star className="h-3 w-3 fill-brand text-brand" /> {b.avaliacao}
                    </p>
                  </div>
                ))}
              </div>
              <Button className="mt-4 w-full rounded-full bg-brand text-brand-foreground hover:bg-brand/90">
                Agendar horário
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}