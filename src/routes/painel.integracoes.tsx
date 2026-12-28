import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { PageHeader } from "@/components/painel/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { chamarEquipe } from "@/lib/equipe";
import { useTenant } from "@/lib/tenant";

export const Route = createFileRoute("/painel/integracoes")({
  head: () => ({ meta: [{ title: "Integrações — Marrqá" }] }),
  component: Integracoes,
});

interface LinkAgenda { id: string; barbeiro_id: string | null; created_at: string }

function Integracoes() {
  const { barbearia, barbeiros } = useTenant();
  const qc = useQueryClient();
  const chave = ["agenda-links", barbearia.id];
  const q = useQuery({ queryKey: chave, queryFn: () => chamarEquipe<LinkAgenda[]>("agenda_links_listar", { _barbearia_id: barbearia.id }) });
  const [novo, setNovo] = useState<{ quem: string; url: string } | null>(null);

  const gerar = async (barbeiro: string | null) => {
    try {
      const r = await chamarEquipe<{ token: string }>("agenda_link_criar", { _barbearia_id: barbearia.id, _barbeiro_id: barbeiro });
      setNovo({ quem: barbeiro ?? "", url: `${window.location.origin}/api/public/agenda/${r.token}.ics` });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível gerar o link.");
    }
    await qc.invalidateQueries({ queryKey: chave });
  };
  const remover = async (id: string) => {
    try { await chamarEquipe("agenda_link_remover", { _id: id }); setNovo(null); toast.success("Link removido"); } catch { toast.error("Não foi possível remover."); }
    await qc.invalidateQueries({ queryKey: chave });
  };

  return (
    <>
      <PageHeader titulo="Integrações" sub="Leve sua agenda para outros aplicativos." />
      <section className="rounded-2xl border border-border bg-card p-4">
        <h2 className="font-display text-lg font-semibold">Google Agenda, Apple e Outlook</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Gere o link e adicione no seu calendário por “assinar pelo URL”. É só de leitura: o que mudar no calendário não volta para o Marrqá, e o Google pode levar algumas horas para atualizar.
          Quem tiver o link vê horários, serviços e o primeiro nome dos clientes.
        </p>
        <ul className="mt-3 divide-y divide-border">
          {[{ id: null, nome: "Todos os profissionais" }, ...barbeiros.map((b) => ({ id: b.id as string | null, nome: b.nome }))].map((p) => {
            const link = q.data?.find((l) => l.barbeiro_id === p.id);
            return (
              <li key={p.id ?? "todos"} className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium">{p.nome} {link && <span className="font-normal text-muted-foreground">· link ativo</span>}</p>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" className="rounded-full" onClick={() => gerar(p.id)}>{link ? "Gerar outro" : "Gerar link"}</Button>
                    {link && <Button size="sm" variant="ghost" className="rounded-full" onClick={() => remover(link.id)}>Remover</Button>}
                  </div>
                </div>
                {novo?.quem === (p.id ?? "") && (
                  <div className="mt-2 flex gap-2">
                    <Input readOnly aria-label={`Link da agenda de ${p.nome}`} value={novo.url} onFocus={(e) => e.target.select()} />
                    <Button size="sm" className="rounded-full" onClick={() => navigator.clipboard.writeText(novo.url).then(() => toast.success("Copiado"), () => toast.error("Copie manualmente."))}>Copiar</Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <p className="text-xs text-muted-foreground">O link aparece só na hora em que é gerado. Gerar outro desliga o anterior.</p>
      </section>
      <section className="mt-4 rounded-2xl border border-border bg-card p-4 text-sm">
        <h2 className="font-display text-lg font-semibold">WhatsApp</h2>
        <p className="mt-1 text-muted-foreground">Lembretes, disparos e atendente usam o número conectado.</p>
        <Button asChild variant="outline" size="sm" className="mt-2 rounded-full"><Link to="/painel/atendente">Configurar</Link></Button>
      </section>
      <p className="mt-4 text-xs text-muted-foreground">Pagamento online pelo cliente e reserva direto pelo Google ainda não estão disponíveis.</p>
    </>
  );
}
