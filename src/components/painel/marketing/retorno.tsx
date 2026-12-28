import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Estrelas } from "@/components/publico/vitrine";
import { bancoNovo } from "@/lib/opcoes-servicos";
import { dataBR, hojeISO } from "@/lib/tipos";
import { formatarTelefone } from "@/lib/telefone";
import { useTenant } from "@/lib/tenant";
import { conferir, Estado, useLista } from "./comum";

interface Avaliacao { id: string; nome: string; nota: number; comentario: string; resposta: string; visivel: boolean; created_at: string }
interface Fila { id: string; cliente: string; telefone: string; servico_id: string; data: string; status: string }

export function Avaliacoes() {
  const q = useLista<Avaliacao>("avaliacoes", "created_at");
  return (
    <div className="space-y-2">
      <p className="text-sm text-muted-foreground">O cliente avalia pelo Perfil da sua página, depois de um atendimento concluído. Você responde ou oculta, mas não edita.</p>
      <Estado q={q} vazio="Nenhuma avaliação ainda." />
      {q.data?.map((a) => <Cartao key={a.id} a={a} aoMudar={q.recarregar} />)}
    </div>
  );
}

function Cartao({ a, aoMudar }: { a: Avaliacao; aoMudar: () => Promise<unknown> }) {
  const [resposta, setResposta] = useState(a.resposta);
  const mudar = async (v: object) => {
    const { error } = await bancoNovo.from("avaliacoes").update(v).eq("id", a.id);
    if (conferir(error)) await aoMudar();
  };
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium">{a.nome} <span className="text-xs font-normal text-muted-foreground">{dataBR(a.created_at.slice(0, 10))}</span></p>
        <Estrelas nota={a.nota} />
      </div>
      {a.comentario && <p className="mt-1 text-sm text-muted-foreground">{a.comentario}</p>}
      <Textarea aria-label={`Resposta para ${a.nome}`} rows={2} maxLength={600} placeholder="Responder (aparece na página)" className="mt-2" value={resposta} onChange={(e) => setResposta(e.target.value)} />
      <div className="mt-2 flex gap-2">
        <Button size="sm" className="rounded-full" disabled={resposta.trim() === a.resposta} onClick={() => mudar({ resposta: resposta.trim() })}>Salvar resposta</Button>
        <Button size="sm" variant="ghost" className="rounded-full" onClick={() => mudar({ visivel: !a.visivel })}>{a.visivel ? "Ocultar da página" : "Mostrar na página"}</Button>
      </div>
    </div>
  );
}

export function Espera() {
  const { barbearia, servicos } = useTenant();
  const q = useLista<Fila>("lista_espera", "data");
  const hoje = hojeISO(barbearia.fuso);
  const fila = q.data?.filter((f) => f.status !== "removido" && f.data >= hoje).reverse();
  return (
    <div className="space-y-2">
      <p className="text-sm text-muted-foreground">Quem pediu aviso em um dia lotado. Quando abre um horário, a mensagem vai pelo WhatsApp conectado.</p>
      <Estado q={{ ...q, data: fila }} vazio="Ninguém na lista de espera." />
      {fila?.map((f) => (
        <div key={f.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-card p-4">
          <div>
            <p className="font-medium">{f.cliente} <span className="text-sm font-normal text-muted-foreground">{formatarTelefone(f.telefone)}</span></p>
            <p className="text-sm text-muted-foreground">{dataBR(f.data)} · {servicos.find((s) => s.id === f.servico_id)?.nome ?? "Serviço"} · {f.status === "avisado" ? "Avisado" : "Aguardando"}</p>
          </div>
          <Button size="sm" variant="ghost" className="rounded-full" onClick={async () => { const { error } = await bancoNovo.from("lista_espera").update({ status: "removido" }).eq("id", f.id); if (conferir(error)) await q.recarregar(); }}>Remover</Button>
        </div>
      ))}
    </div>
  );
}
