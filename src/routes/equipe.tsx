import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, LogOut } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ProgressoMeta } from "@/components/painel/equipe/progresso-meta";
import { supabase } from "@/integrations/supabase/client";
import { useSessao } from "@/lib/auth";
import { chamarEquipe, guardarConvite, lerConvite, limparConvite, type AcessoEquipe, type ItemAgendaEquipe, type Meta } from "@/lib/equipe";
import { brl, dataBR, hojeISO } from "@/lib/tipos";

export const Route = createFileRoute("/equipe")({
  ssr: false,
  head: () => ({ meta: [{ title: "Área da equipe — Marrqá" }, { name: "robots", content: "noindex" }] }),
  component: AreaEquipe,
});

const STATUS: Record<string, string> = { pendente: "Aguardando", confirmado: "Confirmado", concluido: "Concluído", cancelado: "Cancelado", falta: "Faltou" };
const FORMAS = [["pix", "Pix"], ["dinheiro", "Dinheiro"], ["debito", "Débito"], ["credito", "Crédito"], ["outro", "Outro"]] as const;
const somarDias = (dia: string, n: number) => new Date(Date.parse(`${dia}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

function AreaEquipe() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { user, carregando } = useSessao();
  const [aviso, setAviso] = useState("");

  // O código vem depois do #, que o navegador não envia ao servidor nem a outros sites.
  useEffect(() => {
    const codigo = new URLSearchParams(window.location.hash.slice(1)).get("convite");
    if (codigo) {
      guardarConvite(codigo);
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, []);

  useEffect(() => {
    if (!carregando && !user) navigate({ to: "/auth", search: { modo: undefined }, replace: true });
  }, [carregando, user, navigate]);

  const acessos = useQuery({
    queryKey: ["equipe-acessos", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const codigo = lerConvite();
      if (codigo) {
        try {
          await chamarEquipe("equipe_aceitar", { _codigo: codigo });
          toast.success("Acesso liberado");
        } catch (e) {
          setAviso(e instanceof Error ? e.message : "Convite inválido.");
        }
        limparConvite();
      }
      return chamarEquipe<AcessoEquipe[]>("equipe_meus_acessos");
    },
  });
  const [escolhido, setEscolhido] = useState("");
  const acesso = acessos.data?.find((a) => a.barbeiro_id === escolhido) ?? acessos.data?.[0];

  const sair = async () => {
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", search: { modo: undefined }, replace: true });
  };

  return (
    <div className="min-h-screen bg-canvas font-sans text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <p className="truncate font-display font-semibold">{acesso?.barbearia ?? "Área da equipe"}</p>
            <p className="truncate text-xs text-muted-foreground">{acesso?.profissional ?? user?.email}</p>
          </div>
          <Button variant="ghost" size="sm" onClick={sair}><LogOut className="mr-1.5 h-4 w-4" /> Sair</Button>
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4 py-5">
        {aviso && <p role="alert" className="mb-4 rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{aviso}</p>}
        {acessos.isError && <p role="alert" className="text-sm text-muted-foreground">Não foi possível carregar seu acesso.</p>}
        {acessos.data && !acesso && <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">Esta conta não tem acesso à equipe de nenhum estabelecimento. Peça o link de convite ao responsável.</p>}
        {(acessos.data?.length ?? 0) > 1 && (
          <select aria-label="Estabelecimento" value={acesso?.barbeiro_id} onChange={(e) => setEscolhido(e.target.value)} className="mb-4 h-10 w-full rounded-md border border-input bg-card px-3 text-sm">
            {acessos.data!.map((a) => <option key={a.barbeiro_id} value={a.barbeiro_id}>{a.barbearia} · {a.profissional}</option>)}
          </select>
        )}
        {acesso && <Dia key={acesso.barbeiro_id} acesso={acesso} />}
      </main>
    </div>
  );
}

function Dia({ acesso }: { acesso: AcessoEquipe }) {
  const hoje = hojeISO(acesso.fuso);
  const [dia, setDia] = useState(hoje);
  const qc = useQueryClient();
  const chave = ["equipe-agenda", acesso.barbeiro_id];
  const agenda = useQuery({
    queryKey: [...chave, dia],
    queryFn: () => chamarEquipe<ItemAgendaEquipe[] | null>("equipe_agenda", { _barbeiro_id: acesso.barbeiro_id, _dia: dia }),
    refetchInterval: 60_000,
  });
  const meta = useQuery({
    queryKey: ["equipe-meta", acesso.barbeiro_id],
    queryFn: () => chamarEquipe<Meta | null>("equipe_meta", { _barbeiro_id: acesso.barbeiro_id, _mes: `${hoje.slice(0, 7)}-01` }),
  });
  const ganhos = useQuery({
    queryKey: ["equipe-ganhos", acesso.barbeiro_id, hoje],
    enabled: acesso.ver_ganhos,
    queryFn: () => chamarEquipe<{ bloqueado?: boolean; resumo?: Record<string, number> } | null>("comissoes_relatorio", { _barbearia_id: acesso.barbearia_id, _inicio: `${hoje.slice(0, 7)}-01`, _fim: hoje }),
  });
  const mudar = async (id: string, status: string, forma?: string) => {
    try {
      await chamarEquipe("equipe_atualizar_status", { _barbeiro_id: acesso.barbeiro_id, _id: id, _status: status, _forma: forma ?? null });
      toast.success("Atendimento atualizado");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar.");
    }
    await Promise.all([chave, ["equipe-meta"], ["equipe-ganhos"]].map((queryKey) => qc.invalidateQueries({ queryKey })));
  };
  const hora = new Intl.DateTimeFormat("pt-BR", { timeZone: acesso.fuso, hour: "2-digit", minute: "2-digit" });
  const r = ganhos.data?.resumo;

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <Button variant="outline" size="icon" aria-label="Dia anterior" className="rounded-full" onClick={() => setDia(somarDias(dia, -1))}><ChevronLeft className="h-4 w-4" /></Button>
        <button type="button" className="font-display font-semibold" onClick={() => setDia(hoje)}>{dia === hoje ? "Hoje · " : ""}{dataBR(dia)}</button>
        <Button variant="outline" size="icon" aria-label="Próximo dia" className="rounded-full" onClick={() => setDia(somarDias(dia, 1))}><ChevronRight className="h-4 w-4" /></Button>
      </div>

      <ul className="mt-4 space-y-2">
        {agenda.isPending && <li className="text-sm text-muted-foreground">Carregando…</li>}
        {agenda.isError && <li role="alert" className="text-sm text-muted-foreground">Não foi possível carregar a agenda.</li>}
        {agenda.data?.length === 0 && <li className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">Nada marcado neste dia.</li>}
        {agenda.data?.map((i, n) => !i.meu ? (
          <li key={`${i.inicio}-${n}`} className="flex justify-between rounded-2xl bg-muted px-4 py-2 text-sm text-muted-foreground">
            <span>{hora.format(new Date(i.inicio))} · {i.profissional}</span><span>Ocupado</span>
          </li>
        ) : (
          <li key={i.id} className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-medium">{hora.format(new Date(i.inicio))} · {i.cliente}</p>
                <p className="text-sm text-muted-foreground">{i.servico}</p>
                {i.whatsapp && <a className="text-sm underline" href={`https://wa.me/${i.whatsapp.replace(/\D/g, "").replace(/^(?=\d{10,11}$)/, "55")}`} target="_blank" rel="noopener noreferrer">{i.whatsapp}</a>}
              </div>
              <div className="shrink-0 text-right">
                <p className="text-sm font-semibold">{brl(Number(i.total ?? 0))}</p>
                <span className="mt-1 inline-block rounded-full bg-muted px-2 py-0.5 text-xs">{STATUS[i.status] ?? i.status}</span>
              </div>
            </div>
            {acesso.alterar_status && ["pendente", "confirmado"].includes(i.status) && (
              <div className="mt-3 flex flex-wrap gap-2">
                {i.status === "pendente" && <Button size="sm" className="rounded-full" onClick={() => mudar(i.id!, "confirmado")}>Confirmar</Button>}
                {dia <= hoje && <Button size="sm" variant="outline" className="rounded-full" onClick={() => mudar(i.id!, "concluido")}>Concluir</Button>}
                {dia <= hoje && <Button size="sm" variant="outline" className="rounded-full" onClick={() => mudar(i.id!, "falta")}>Faltou</Button>}
                <Button size="sm" variant="ghost" className="rounded-full" onClick={() => window.confirm("Cancelar este atendimento?") && mudar(i.id!, "cancelado")}>Cancelar</Button>
              </div>
            )}
            {acesso.alterar_status && i.status === "concluido" && !i.forma_pagamento && (
              <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Forma de pagamento">
                <span className="text-xs text-muted-foreground">Recebido em:</span>
                {FORMAS.map(([v, t]) => <Button key={v} size="sm" variant="outline" className="rounded-full" onClick={() => mudar(i.id!, "concluido", v)}>{t}</Button>)}
              </div>
            )}
          </li>
        ))}
      </ul>

      {meta.data && (
        <section className="mt-6 rounded-2xl border border-border bg-card p-4">
          <h2 className="mb-3 font-display font-semibold">Meu mês</h2>
          <ProgressoMeta meta={meta.data} />
          {r && (
            <p className="mt-3 text-sm">Comissão <strong>{brl(Number(r["comissoes"] ?? 0))}</strong> · a receber <strong>{brl(Number(r["a_pagar"] ?? 0))}</strong></p>
          )}
        </section>
      )}
    </>
  );
}
