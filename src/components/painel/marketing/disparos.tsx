import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/painel/form-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { chamarEquipe } from "@/lib/equipe";
import { useTenant } from "@/lib/tenant";
import { Estado } from "./comum";

interface Campanha { id: string; nome: string; texto: string; status: string; created_at: string; total: number; enviados: number; falhas: number; pulados: number }
const STATUS: Record<string, string> = { enviando: "Enviando", concluida: "Concluído", cancelada: "Cancelado" };

export function Disparos() {
  const { barbearia } = useTenant();
  const qc = useQueryClient();
  const [nome, setNome] = useState("");
  const [texto, setTexto] = useState("");
  const [publico, setPublico] = useState("sumidos");
  const [dias, setDias] = useState(60);
  const [etiqueta, setEtiqueta] = useState("");
  const [confirmar, setConfirmar] = useState(false);
  const filtro = { _barbearia_id: barbearia.id, _publico: publico, _dias: dias, _etiqueta: etiqueta.trim() };
  const contagem = useQuery({ queryKey: ["campanha-publico", filtro], queryFn: () => chamarEquipe<number>("campanha_contar", filtro) });
  const lista = useQuery({
    queryKey: ["campanhas", barbearia.id],
    queryFn: () => chamarEquipe<Campanha[]>("campanhas_resumo", { _barbearia_id: barbearia.id }),
    refetchInterval: 60_000,
  });
  const atualizar = () => Promise.all([qc.invalidateQueries({ queryKey: ["campanhas"] }), qc.invalidateQueries({ queryKey: ["campanha-publico"] })]);
  const fazer = async (f: () => Promise<unknown>, ok: string) => {
    try { await f(); toast.success(ok); } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível concluir."); }
    await atualizar();
  };
  const n = contagem.data ?? 0;

  return (
    <div className="space-y-5">
      <form className="space-y-3 rounded-2xl border border-border bg-card p-4" onSubmit={(e) => { e.preventDefault(); setConfirmar(true); }}>
        <label className="block text-sm font-medium">Nome do disparo (só você vê)<Input className="mt-1" required minLength={2} maxLength={60} value={nome} onChange={(e) => setNome(e.target.value)} /></label>
        <label className="block text-sm font-medium">Mensagem<Textarea className="mt-1" rows={3} required minLength={5} maxLength={600} value={texto} onChange={(e) => setTexto(e.target.value)} /></label>
        <p className="text-xs text-muted-foreground">Vai como: “Olá, Nome! Uma mensagem da {barbearia.nome} para você: sua mensagem. Se não quiser mais receber mensagens como esta, responda PARAR.”</p>
        <div className="flex flex-wrap items-end gap-3">
          <label className="block text-sm font-medium">Para quem
            <select value={publico} onChange={(e) => setPublico(e.target.value)} className="mt-1 block h-10 rounded-md border border-input bg-background px-3 text-sm">
              <option value="sumidos">Quem não vem há um tempo</option>
              <option value="etiqueta">Clientes com uma etiqueta</option>
              <option value="todos">Todos os clientes</option>
            </select>
          </label>
          {publico === "sumidos" && <label className="block text-sm font-medium">Há mais de (dias)<Input type="number" min={7} max={720} className="mt-1 w-28" value={dias} onChange={(e) => setDias(Number(e.target.value) || 60)} /></label>}
          {publico === "etiqueta" && <label className="block text-sm font-medium">Etiqueta<Input className="mt-1 w-40" value={etiqueta} onChange={(e) => setEtiqueta(e.target.value)} /></label>}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm" role="status">{contagem.isPending ? "Contando…" : `${n} ${n === 1 ? "cliente vai receber" : "clientes vão receber"}`}</p>
          <Button type="submit" className="rounded-full" disabled={!n}>Revisar e enviar</Button>
        </div>
        <p className="text-xs text-muted-foreground">Envio aos poucos, entre 9h e 20h. Até 500 por disparo, 3 disparos por dia, e cada cliente recebe no máximo um a cada 7 dias. Mensagens em massa podem fazer o WhatsApp bloquear o número.</p>
      </form>
      <ConfirmDialog open={confirmar} onOpenChange={setConfirmar} titulo={`Enviar para ${n} ${n === 1 ? "cliente" : "clientes"}?`} descricao={`“${texto}” Mensagens já enviadas não podem ser apagadas.`}
        onConfirm={async () => {
          setConfirmar(false);
          await fazer(async () => { await chamarEquipe("campanha_criar", { ...filtro, _nome: nome, _texto: texto }); setNome(""); setTexto(""); }, "Disparo na fila");
        }} />
      <Estado q={lista} vazio="Nenhum disparo ainda." />
      <ul className="space-y-2">
        {lista.data?.map((c) => (
          <li key={c.id} className="rounded-2xl border border-border bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-medium">{c.nome}</p>
              <span className="rounded-full bg-muted px-2.5 py-1 text-xs">{STATUS[c.status] ?? c.status}</span>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">{c.texto}</p>
            <p className="mt-2 text-xs">{c.enviados} de {c.total} enviados{c.falhas ? ` · ${c.falhas} com falha` : ""}{c.pulados ? ` · ${c.pulados} ${c.pulados === 1 ? "pulado" : "pulados"}` : ""}</p>
            {c.status === "enviando" && <Button size="sm" variant="outline" className="mt-2 rounded-full" onClick={() => fazer(() => chamarEquipe("campanha_cancelar", { _id: c.id }), "Disparo cancelado")}>Cancelar o que falta</Button>}
          </li>
        ))}
      </ul>
    </div>
  );
}
