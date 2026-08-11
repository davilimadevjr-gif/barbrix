import { createFileRoute } from "@tanstack/react-router";
import { Gift, Package, Scissors } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { brl } from "@/lib/mock-data";
import { useTenant } from "@/lib/tenant";

export const Route = createFileRoute("/b/$slug/perfil")({
  head: ({ params }) => ({
    meta: [
      { title: `Meu perfil — ${params.slug}` },
      {
        name: "description",
        content: "Histórico de cortes, produtos comprados e progresso do seu cartão fidelidade.",
      },
      { property: "og:title", content: "Meu perfil na barbearia" },
      { property: "og:description", content: "Histórico de cortes, compras e fidelidade." },
    ],
  }),
  component: Perfil,
});

function Perfil() {
  const { servicos, barbeiros, produtos } = useTenant();
  const visitas = 8;
  const meta = 10;

  const historico = [
    { data: "05/08/2026", servico: servicos[0], barbeiro: barbeiros[0], total: 55 },
    { data: "18/07/2026", servico: servicos[2], barbeiro: barbeiros[1], total: 85 },
    { data: "01/07/2026", servico: servicos[0], barbeiro: barbeiros[0], total: 55 },
  ];

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-brand bg-card p-6 shadow-[var(--shadow-soft)]">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft">
            <Gift className="h-5 w-5" />
          </span>
          <div>
            <h2 className="font-display text-lg font-semibold">Cartão fidelidade</h2>
            <p className="text-sm text-muted-foreground">
              Faltam {meta - visitas} cortes para ganhar 1 grátis
            </p>
          </div>
        </div>
        <Progress value={(visitas / meta) * 100} className="mt-4" />
        <div className="mt-3 flex gap-1.5">
          {Array.from({ length: meta }).map((_, i) => (
            <span
              key={i}
              className={`h-7 w-7 rounded-full border text-center text-xs leading-6 ${
                i < visitas ? "border-brand bg-brand text-brand-foreground" : "border-border"
              }`}
            >
              {i + 1}
            </span>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-3 font-display text-lg font-semibold">Histórico de agendamentos</h2>
        <ul className="space-y-3">
          {historico.map((h) => (
            <li
              key={h.data}
              className="flex items-center gap-4 rounded-2xl border border-border bg-card p-4"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-muted">
                <Scissors className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{h.servico?.nome}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {h.data} · {h.barbeiro?.nome}
                </p>
              </div>
              <span className="text-sm">{brl(h.total)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="mb-3 font-display text-lg font-semibold">Produtos comprados</h2>
        <ul className="space-y-3">
          {produtos.slice(0, 2).map((p) => (
            <li
              key={p.id}
              className="flex items-center gap-4 rounded-2xl border border-border bg-card p-4"
            >
              <img
                src={p.foto}
                alt={p.nome}
                loading="lazy"
                width={48}
                height={48}
                className="h-12 w-12 rounded-xl object-cover"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{p.nome}</p>
                <p className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Package className="h-3 w-3" /> Retirado na barbearia
                </p>
              </div>
              <span className="text-sm">{brl(p.preco)}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}