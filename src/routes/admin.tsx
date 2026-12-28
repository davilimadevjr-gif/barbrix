import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ClienteDialogo } from "@/components/admin/cliente-dialogo";
import { ProvedorIA } from "@/components/admin/provedor-ia";
import { Metricas, Planos, Registros } from "@/components/admin/visao-geral";
import { Usuarios } from "@/components/admin/usuarios";
import { supabase } from "@/integrations/supabase/client";
import { abrirPainelDoCliente, erroAdm, rpcAdm as rpc } from "@/lib/adm";
import { useEhAdm, useSessao } from "@/lib/auth";

export const Route = createFileRoute("/admin")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Painel adm — Marrqá" },
      { name: "description", content: "Visão interna dos estabelecimentos assinantes do Marrqá." },
      { property: "og:title", content: "Painel adm — Marrqá" },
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

  const { data: ehAdmin, isPending: verificando } = useEhAdm(user?.id);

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
          Esta área é só da equipe Marrqá.
        </p>
        <Link to="/painel" className="text-sm underline">
          Voltar ao meu painel
        </Link>
      </div>
    );
  }

  return <Painel meuId={user.id} />;
}

interface Cliente {
  id: string; nome: string; slug: string; criado_em: string; email: string | null;
  plano: string | null; assinatura: string | null; acesso: "liberado" | "carencia" | "leitura"; ajuste: Ajuste | null;
  ia_ativa: boolean; ia_limite: number; ia_limite_ajuste: number | null; ia_conversas: number;
  whatsapp: "conectado" | "caiu" | null; agendamentos: number;
  chamadas: number; falhas: number; tokens_entrada: number; tokens_saida: number;
}
type Ajuste = "bloqueado" | "liberado";
interface DadosPainel { acesso_livre: boolean; preco: { entrada: number | null; saida: number | null }; clientes: Cliente[] }

const num = (n: number) => n.toLocaleString("pt-BR");
const usd = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "USD" });
const mesAtual = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit" }).format(new Date());
const ASSINATURA: Record<string, string> = { trialing: "em teste", active: "em dia", past_due: "atrasada", canceled: "cancelada", unpaid: "não paga" };
const ACESSO = { liberado: "Liberado", carencia: "Pagamento atrasado", leitura: "Bloqueado" } as const;

function Painel({ meuId }: { meuId: string }) {
  const qc = useQueryClient();
  const [mes, setMes] = useState(mesAtual);
  const [busca, setBusca] = useState("");
  const [editando, setEditando] = useState<string | "novo" | null>(null);
  const [abrindo, setAbrindo] = useState(false);
  const { data, isError, isPending } = useQuery({
    queryKey: ["admin-painel", mes],
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await rpc("admin_painel", { _mes: `${mes}-01` });
      if (error) throw new Error(error.message);
      return data as DadosPainel;
    },
  });
  const executar = async (nome: string, args: Record<string, unknown>) => {
    const { error } = await rpc(nome, args);
    if (error) toast.error(erroAdm(error)); else toast.success("Salvo.");
    await qc.invalidateQueries({ queryKey: ["admin-painel"] });
  };

  const clientes = data?.clientes ?? [];
  const t = busca.trim().toLowerCase();
  const lista = clientes.filter((c) => !t || `${c.nome} ${c.slug} ${c.email}`.toLowerCase().includes(t));
  const { entrada, saida } = data?.preco ?? { entrada: null, saida: null };
  const custo = (c: { tokens_entrada: number; tokens_saida: number }) =>
    entrada == null || saida == null ? null : (c.tokens_entrada * entrada + c.tokens_saida * saida) / 1_000_000;
  const total = clientes.reduce((t, c) => ({ tokens_entrada: t.tokens_entrada + c.tokens_entrada, tokens_saida: t.tokens_saida + c.tokens_saida }), { tokens_entrada: 0, tokens_saida: 0 });
  const custoTotal = custo(total);

  const salvarPreco = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void executar("admin_preco_ia", { _entrada: Number(f.get("entrada")), _saida: Number(f.get("saida")) });
  };

  return (
    <div className="min-h-screen bg-canvas px-4 py-8 md:px-6 font-sans">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight">Painel adm</h1>
            <p className="mt-1 text-sm text-muted-foreground">Clientes, usuários e consumo de IA.</p>
          </div>
          <label className="text-sm"><span className="mb-1 block text-xs text-muted-foreground">Mês</span>
            <Input type="month" value={mes} max={mesAtual()} onChange={(e) => { if (e.target.value) setMes(e.target.value); }} /></label>
        </div>

        <Tabs defaultValue="clientes">
          <TabsList className="max-w-full justify-start overflow-x-auto"><TabsTrigger value="clientes">Clientes</TabsTrigger><TabsTrigger value="usuarios">Usuários</TabsTrigger><TabsTrigger value="metricas">Métricas</TabsTrigger><TabsTrigger value="planos">Planos</TabsTrigger><TabsTrigger value="registro">Registro</TabsTrigger><TabsTrigger value="config">Configurações</TabsTrigger></TabsList>
          <TabsContent value="metricas" className="mt-5"><Metricas /></TabsContent>
          <TabsContent value="planos" className="mt-5"><Planos /></TabsContent>
          <TabsContent value="registro" className="mt-5"><Registros /></TabsContent>
          <TabsContent value="usuarios" className="mt-5"><Usuarios meuId={meuId} /></TabsContent>
          <TabsContent value="config" className="mt-5 space-y-6">
            <ProvedorIA />
            {data && <label className="flex items-start gap-4 rounded-2xl border border-border bg-card p-4 text-sm">
              <Switch checked={data.acesso_livre} onCheckedChange={(v) => {
                if (!v && !confirm("Desligar o acesso livre? Quem está com o teste vencido e sem assinatura fica só com leitura, e a agenda online dele para.")) return;
                void executar("admin_acesso_livre", { _ligado: v });
              }} />
              <span><b className="font-medium">Acesso livre</b><span className="block text-muted-foreground">Ligado, todos usam o plano completo sem pagar, menos quem você bloquear.</span></span>
            </label>}
        {data && <form key={`${entrada}-${saida}`} onSubmit={salvarPreco} className="flex flex-wrap items-end gap-3 rounded-2xl border border-border bg-card p-4">
          <label className="text-sm"><span className="mb-1 block text-xs text-muted-foreground">Entrada (US$ por 1 milhão de tokens)</span><Input name="entrada" type="number" min={0} step="any" required defaultValue={entrada ?? ""} /></label>
          <label className="text-sm"><span className="mb-1 block text-xs text-muted-foreground">Saída (US$ por 1 milhão de tokens)</span><Input name="saida" type="number" min={0} step="any" required defaultValue={saida ?? ""} /></label>
          <Button type="submit" variant="outline">Salvar preço</Button>
          <p className="basis-full text-xs text-muted-foreground">Use o preço do seu modelo no site da OpenAI. O valor cobrado de verdade está na sua conta da OpenAI; aqui é uma estimativa, sem desconto de cache.</p>
        </form>}
          </TabsContent>
          <TabsContent value="clientes" className="mt-5 space-y-6">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[["Clientes", num(clientes.length)], ["Tokens de entrada", num(total.tokens_entrada)], ["Tokens de saída", num(total.tokens_saida)], ["Custo estimado", custoTotal == null ? "Informe o preço" : usd(custoTotal)]].map(([t, v]) => (
            <div key={t} className="rounded-2xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">{t}</p><p className="mt-1 truncate font-display text-xl font-bold">{v}</p></div>
          ))}
        </div>


        <div className="flex flex-wrap gap-3">
          <Input aria-label="Buscar cliente" placeholder="Buscar por nome, link ou e-mail" className="max-w-sm" value={busca} onChange={(e) => setBusca(e.target.value)} />
          <Button onClick={() => setEditando("novo")}>Novo cliente</Button>
        </div>

        {isError ? <p role="alert" className="text-sm text-destructive">Não foi possível carregar os clientes.</p> : isPending ? <p role="status" className="text-sm text-muted-foreground">Carregando clientes…</p> : (
          <div className="overflow-x-auto rounded-2xl border border-border bg-card">
            <table className="w-full min-w-[60rem] text-left text-sm">
              <thead className="border-b border-border text-xs text-muted-foreground"><tr>
                {["Cliente", "Situação", "WhatsApp", "Agendamentos", "Conversas IA", "Tokens (entrada / saída)", "Custo", "Acesso", "Limite de conversas IA"].map((t) => <th key={t} className="px-4 py-3 font-medium">{t}</th>)}
              </tr></thead>
              <tbody className="divide-y divide-border">
                {lista.map((c) => {
                  const v = custo(c);
                  return (
                    <tr key={c.id} className="align-top">
                      <td className="px-4 py-3"><Link to="/b/$slug" params={{ slug: c.slug }} className="font-medium underline-offset-2 hover:underline">{c.nome}</Link>
                        <p className="text-xs text-muted-foreground">{c.email}</p><p className="text-xs text-muted-foreground">desde {new Date(c.criado_em).toLocaleDateString("pt-BR")}</p>
                        <div className="mt-2 flex gap-2">
                          <Button size="sm" disabled={abrindo || !c.email} onClick={async () => { setAbrindo(true); await abrirPainelDoCliente(c.id); setAbrindo(false); }}>Abrir painel</Button>
                          <Button size="sm" variant="outline" onClick={() => setEditando(c.id)}>Editar</Button>
                        </div></td>
                      <td className="px-4 py-3"><span className={c.acesso === "leitura" ? "text-destructive" : ""}>{ACESSO[c.acesso]}</span><p className="text-xs text-muted-foreground">{c.assinatura ? `Assinatura ${ASSINATURA[c.assinatura] ?? c.assinatura}` : "Sem assinatura"}</p></td>
                      <td className="px-4 py-3">{c.whatsapp === "conectado" ? "Conectado" : c.whatsapp === "caiu" ? <span className="text-destructive">Desconectou</span> : "Não conectado"}<p className="text-xs text-muted-foreground">IA {c.ia_ativa ? "ligada" : "desligada"}</p></td>
                      <td className="px-4 py-3 tabular-nums">{num(c.agendamentos)}</td>
                      <td className="px-4 py-3 tabular-nums">{num(c.ia_conversas)} de {num(c.ia_limite)}</td>
                      <td className="whitespace-nowrap px-4 py-3 tabular-nums">{num(c.tokens_entrada)} / {num(c.tokens_saida)}<p className="text-xs text-muted-foreground">{num(c.chamadas)} chamadas{c.falhas > 0 && <span className="text-destructive"> · {num(c.falhas)} com falha</span>}</p></td>
                      <td className="px-4 py-3 tabular-nums">{v == null ? "—" : usd(v)}</td>
                      <td className="px-4 py-3">
                        <select aria-label={`Acesso de ${c.nome}`} className="h-9 rounded-lg border border-input bg-card px-3" value={c.ajuste ?? ""}
                          onChange={(e) => {
                            const a = (e.target.value || null) as Ajuste | null;
                            if (a === "bloqueado" && !confirm(`Bloquear ${c.nome}? O painel fica só para leitura, e a IA e a agenda online param.`)) return;
                            void executar("admin_ajustar", { _barbearia_id: c.id, _acesso: a, _ia_conversas_mes: c.ia_limite_ajuste });
                          }}>
                          <option value="">Segue a assinatura</option><option value="liberado">Liberado</option><option value="bloqueado">Bloqueado</option>
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <form key={c.ia_limite_ajuste} className="flex gap-2" onSubmit={(e) => {
                          e.preventDefault();
                          const t = String(new FormData(e.currentTarget).get("limite"));
                          void executar("admin_ajustar", { _barbearia_id: c.id, _acesso: c.ajuste, _ia_conversas_mes: t === "" ? null : Number(t) });
                        }}>
                          <Input name="limite" aria-label={`Limite de conversas de ${c.nome}`} type="number" min={0} max={1000000} className="h-9 w-24" placeholder="Plano" defaultValue={c.ia_limite_ajuste ?? ""} />
                          <Button type="submit" size="sm" variant="outline">Salvar</Button>
                        </form>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {lista.length === 0 && <p className="p-4 text-sm text-muted-foreground">Nenhum cliente encontrado.</p>}
          </div>
        )}
          </TabsContent>
        </Tabs>
        {editando && <ClienteDialogo id={editando === "novo" ? null : editando} aoFechar={() => setEditando(null)} />}
      </div>
    </div>
  );
}
