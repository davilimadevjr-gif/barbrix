import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { descreverMudancas, type RegistroHistorico } from "@/lib/historico-agendamento";
import type { Agendamento, Barbeiro, Servico } from "@/lib/tipos";

// Tabela e função novas (migração 0038) ainda não estão nos tipos gerados.
const db = supabase as unknown as {
  rpc: (fn: string, args: object) => Promise<{ data: unknown; error: unknown }>;
  from: (t: string) => ReturnType<typeof supabase.from>;
};

export function NotaInterna({ ag, notaAntiga }: { ag: Agendamento; notaAntiga?: string | undefined }) {
  const qc = useQueryClient();
  // Notas que ficavam só neste aparelho aparecem aqui para serem salvas no sistema.
  const inicial = ag.nota_interna || notaAntiga || "";
  const [texto, setTexto] = useState(inicial);
  const [salva, setSalva] = useState(ag.nota_interna ?? "");
  const [enviando, setEnviando] = useState(false);
  useEffect(() => {
    setTexto(inicial);
    setSalva(ag.nota_interna ?? "");
  }, [ag.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const salvar = async () => {
    setEnviando(true);
    const { data, error } = await db.rpc("painel_salvar_nota", { _id: ag.id, _nota: texto });
    setEnviando(false);
    if (error || data !== true) {
      toast.error("Não foi possível salvar a nota.");
      return;
    }
    setSalva(texto);
    toast.success("Nota salva");
    await qc.invalidateQueries();
  };

  return (
    <div className="flex-1 space-y-2">
      <Textarea
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        maxLength={2000}
        aria-label="Nota interna"
        placeholder="Nota interna (só a equipe vê)"
        className="min-h-36 rounded-xl"
      />
      {texto !== salva && (
        <Button size="sm" disabled={enviando} onClick={() => void salvar()}>
          Salvar nota
        </Button>
      )}
    </div>
  );
}

export function HistoricoAgendamento({ ag, servicos, barbeiros, fuso }: { ag: Agendamento; servicos: Servico[]; barbeiros: Barbeiro[]; fuso: string }) {
  const { data, isError } = useQuery({
    queryKey: ["agendamento_historico", ag.id, ag.status, ag.data_hora],
    queryFn: async () => {
      const { data, error } = await db.from("agendamento_historico").select("*").eq("agendamento_id" as never, ag.id).order("id" as never);
      if (error) throw error;
      return data as unknown as RegistroHistorico[];
    },
  });
  return (
    <div>
      <p className="mb-2 text-sm font-medium">Histórico</p>
      {isError && <p className="text-xs text-destructive">Não foi possível carregar o histórico.</p>}
      {data && !data.length && <p className="text-xs text-muted-foreground">Sem alterações registradas.</p>}
      <ul className="space-y-2 border-l border-border pl-4">
        {data?.map((h) => (
          <li key={h.id}>
            {descreverMudancas(h, servicos, barbeiros, fuso).map((linha) => (
              <p key={linha} className="text-sm">{linha}</p>
            ))}
            <p className="text-xs text-muted-foreground">
              {new Date(h.created_at).toLocaleString("pt-BR", { timeZone: fuso, dateStyle: "short", timeStyle: "short" })}
              {" · "}
              {h.autor ? "pela equipe" : "pelo cliente ou pelo sistema"}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
