import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { modelosWA } from "@/lib/whatsapp.functions";
import { MODELOS_WA, STATUS_MODELO, type NomeModelo } from "@/lib/whatsapp-modelos";

interface Linha { nome: string; status: string; motivo: string | null }

export function useModelosWA(barbeariaId: string) {
  return useQuery({
    queryKey: ["wa-modelos", barbeariaId],
    refetchInterval: 60_000,
    queryFn: async () => ((await supabase.from("whatsapp_modelos").select("nome, status, motivo").eq("barbearia_id", barbeariaId)).data ?? []) as Linha[],
  });
}

const cor = (s: string) => (s === "APPROVED" ? "secondary" : s === "PENDING" || s === "IN_APPEAL" ? "outline" : "destructive") as "secondary" | "outline" | "destructive";

/** Aviso em Atendente IA enquanto algum modelo não estiver aprovado. */
export function AvisoModelosWA({ barbeariaId }: { barbeariaId: string }) {
  const { data: cfg } = useQuery({
    queryKey: ["wa-conectado", barbeariaId],
    queryFn: async () => !!(await supabase.from("whatsapp_config").select("barbearia_id").eq("barbearia_id", barbeariaId).maybeSingle()).data,
  });
  const { data = [] } = useModelosWA(barbeariaId);
  if (!cfg) return null;
  const faltam = MODELOS_WA.filter((m) => data.find((d) => d.nome === m.nome)?.status !== "APPROVED");
  if (!faltam.length) return null;
  return (
    <div role="alert" className="flex gap-3 rounded-2xl border border-brand/40 bg-brand/10 p-4 text-sm">
      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-brand" />
      <div>
        <p className="font-semibold">Modelos do WhatsApp aguardando aprovação da Meta</p>
        <p className="mt-1 text-foreground/80">
          Enquanto não forem aprovados, não serão enviados: {faltam.map((m) => m.rotulo.toLowerCase()).join("; ")}. A IA continua respondendo quem mandar mensagem.
        </p>
      </div>
    </div>
  );
}

export function ModelosWA({ barbeariaId }: { barbeariaId: string }) {
  const qc = useQueryClient();
  const fn = useServerFn(modelosWA);
  const { data = [] } = useModelosWA(barbeariaId);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const rodar = async (reenviar?: NomeModelo) => {
    setOcupado(reenviar ?? "todos");
    try {
      const r = await fn({ data: { reenviar } });
      if (!r.ok) toast.error(("erro" in r && r.erro) || "Não foi possível falar com a Meta.");
      else toast.success(reenviar ? "Modelo reenviado para análise." : "Status atualizado.");
    } catch { toast.error("Não foi possível falar com a Meta."); }
    setOcupado(null);
    qc.invalidateQueries({ queryKey: ["wa-modelos", barbeariaId] });
  };
  const semPermissao = data.some((d) => d.status === "SEM_PERMISSAO");
  return (
    <div className="space-y-3 border-t border-border/60 pt-4">
      <div className="flex items-center justify-between gap-2">
        <p className="font-medium">Modelos de mensagem na Meta</p>
        <Button size="sm" variant="ghost" onClick={() => rodar()} disabled={!!ocupado}><RefreshCw className="mr-1 h-3.5 w-3.5" /> Atualizar</Button>
      </div>
      <ul className="divide-y divide-border rounded-xl border border-border/60">
        {MODELOS_WA.map((m) => {
          const l = data.find((d) => d.nome === m.nome);
          const st = l?.status ?? "NAO_CRIADO";
          return (
            <li key={m.nome} className="flex flex-wrap items-start gap-2 px-3 py-2 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{m.rotulo}</p>
                <p className="text-xs text-muted-foreground"><code>{m.nome}</code></p>
                {l?.motivo && <p className="mt-1 text-xs text-destructive">Motivo: {l.motivo}</p>}
              </div>
              <Badge variant={cor(st)}>{STATUS_MODELO[st] ?? st}</Badge>
              {["REJECTED", "ERRO", "NAO_CRIADO"].includes(st) && (
                <Button size="sm" variant="outline" onClick={() => rodar(m.nome)} disabled={!!ocupado}>Reenviar</Button>
              )}
            </li>
          );
        })}
      </ul>
      {semPermissao && (
        <details open className="rounded-xl bg-muted p-3 text-sm">
          <summary className="cursor-pointer font-medium">O token não pode criar modelos — crie manualmente</summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted-foreground">
            <li>Ou gere um novo token com a permissão <b>whatsapp_business_management</b> e salve a conexão de novo.</li>
            <li>Ou abra o WhatsApp Manager → Modelos de mensagem → Criar modelo, categoria <b>Utilidade</b>, idioma <b>Português (BR)</b>, e cadastre cada um abaixo com o nome exato.</li>
            <li>Depois clique em Atualizar aqui.</li>
          </ol>
          <div className="mt-3 space-y-3">
            {MODELOS_WA.map((m) => (
              <div key={m.nome} className="rounded-lg bg-background p-3 text-xs">
                <p className="font-semibold">{m.nome}</p>
                <p className="mt-1 whitespace-pre-wrap">{m.corpo}</p>
                {m.exemplos.length > 0 && <p className="mt-1 text-muted-foreground">Exemplos: {m.exemplos.map((e, i) => `{{${i + 1}}} ${e}`).join(" · ")}</p>}
                {m.botoes.length > 0 && <p className="mt-1 text-muted-foreground">Botões de resposta rápida: {m.botoes.join(" e ")}</p>}
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
