import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { erroAdm, rpcAdm } from "@/lib/adm";

async function ler<T>(fn: string) {
  const { data, error } = await rpcAdm(fn);
  if (error) throw new Error(error.message);
  return data as T;
}
const cartao = "rounded-2xl border border-border bg-card p-4";
const quando = (d: string | null) => (d ? new Date(d).toLocaleString("pt-BR") : "agora");
const Aviso = ({ erro }: { erro: boolean }) => <p role={erro ? "alert" : "status"} className="text-sm text-muted-foreground">{erro ? "Não foi possível carregar." : "Carregando…"}</p>;

interface Metricas {
  estabelecimentos: number; novos_30: number; ativos_30: number; usuarios: number; agendamentos_30: number; cancelados_30: number;
  assinaturas: Record<string, number>;
  falhas: { estabelecimento: string; origem: string; quantidade: number; ultima: string | null; erro: string | null }[];
}
const ASSINATURA: Record<string, string> = { trialing: "Em teste", active: "Em dia", past_due: "Atrasadas", canceled: "Canceladas", unpaid: "Não pagas" };

export function Metricas() {
  const q = useQuery({ queryKey: ["admin-metricas"], queryFn: () => ler<Metricas>("admin_metricas"), refetchInterval: 60_000 });
  if (!q.data) return <Aviso erro={q.isError} />;
  const m = q.data;
  const numeros: [string, number][] = [["Estabelecimentos", m.estabelecimentos], ["Novos em 30 dias", m.novos_30], ["Com agendamento em 30 dias", m.ativos_30], ["Usuários", m.usuarios], ["Agendamentos criados em 30 dias", m.agendamentos_30], ["Desses, cancelados", m.cancelados_30],
    ...Object.entries(m.assinaturas).map(([k, v]): [string, number] => [`Assinaturas: ${(ASSINATURA[k] ?? k).toLowerCase()}`, v])];
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {numeros.map(([t, v]) => <div key={t} className={cartao}><p className="text-xs text-muted-foreground">{t}</p><p className="mt-1 font-display text-xl font-bold">{v.toLocaleString("pt-BR")}</p></div>)}
      </div>
      <section className={cartao}>
        <h2 className="font-display text-base font-semibold">Falhas nos últimos 7 dias</h2>
        {m.falhas.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">Nenhuma falha registrada.</p> : (
          <ul className="mt-2 divide-y divide-border text-sm">
            {m.falhas.map((f) => (
              <li key={`${f.estabelecimento}-${f.origem}`} className="py-2">
                <p><b className="font-medium">{f.estabelecimento}</b> · {f.origem}: {f.quantidade} <span className="text-xs text-muted-foreground">última {quando(f.ultima)}</span></p>
                {f.erro && <p className="break-words text-xs text-muted-foreground">{f.erro}</p>}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-muted-foreground">Erros do servidor web não aparecem aqui; ficam no log do contêiner.</p>
      </section>
    </div>
  );
}

interface Plano { plano: string; nome: string; max_barbeiros: number | null; ia_conversas_mes: number; relatorios: boolean; comissao_automatica: boolean; multi_unidades: boolean; atendente_ia: boolean; dias_trial: number }
const RECURSOS = [["relatorios", "Relatórios"], ["comissao_automatica", "Comissão automática"], ["multi_unidades", "Várias unidades"], ["atendente_ia", "Atendente IA"]] as const;

export function Planos() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["admin-planos"], queryFn: () => ler<Plano[]>("admin_planos") });
  if (!q.data) return <Aviso erro={q.isError} />;
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">A mudança vale na hora para quem está no plano. Preços não mudam por aqui.</p>
      {q.data.map((p) => (
        <form key={JSON.stringify(p)} className={`${cartao} flex flex-wrap items-end gap-4`} onSubmit={async (e) => {
          e.preventDefault();
          if (!confirm(`Salvar os limites do plano ${p.nome}?`)) return;
          const f = new FormData(e.currentTarget);
          const max = String(f.get("max_barbeiros"));
          const { error } = await rpcAdm("admin_plano_salvar", {
            _plano: p.plano, _max_barbeiros: max === "" ? null : Number(max), _ia_conversas: Number(f.get("ia")), _relatorios: f.has("relatorios"),
            _comissao: f.has("comissao_automatica"), _multi: f.has("multi_unidades"), _atendente: f.has("atendente_ia"), _dias_trial: Number(f.get("dias")),
          });
          if (error) toast.error(erroAdm(error)); else toast.success("Salvo.");
          await qc.invalidateQueries({ queryKey: ["admin-planos"] });
        }}>
          <h2 className="basis-full font-display text-base font-semibold">{p.nome}</h2>
          <label className="text-xs text-muted-foreground">Máx. de profissionais<Input name="max_barbeiros" type="number" min={1} placeholder="Sem limite" defaultValue={p.max_barbeiros ?? ""} className="mt-1 w-32" /></label>
          <label className="text-xs text-muted-foreground">Conversas de IA por mês<Input name="ia" type="number" min={0} required defaultValue={p.ia_conversas_mes} className="mt-1 w-32" /></label>
          <label className="text-xs text-muted-foreground">Dias de teste<Input name="dias" type="number" min={0} max={90} required defaultValue={p.dias_trial} className="mt-1 w-24" /></label>
          {RECURSOS.map(([k, t]) => <label key={k} className="flex h-10 items-center gap-2 text-sm"><input type="checkbox" name={k} defaultChecked={p[k]} className="h-4 w-4" />{t}</label>)}
          <Button type="submit" variant="outline">Salvar</Button>
        </form>
      ))}
    </div>
  );
}

interface Registro { id: number; acao: string; alvo: string; created_at: string; adm: string | null }

export function Registros() {
  const q = useQuery({ queryKey: ["admin-registros"], queryFn: () => ler<Registro[]>("admin_registros") });
  if (!q.data) return <Aviso erro={q.isError} />;
  return (
    <div className={cartao}>
      <p className="text-xs text-muted-foreground">Últimas 200 ações de quem administra.</p>
      {q.data.length === 0 ? <p className="mt-2 text-sm">Nenhuma ação registrada.</p> : (
        <ul className="mt-2 divide-y divide-border text-sm">
          {q.data.map((r) => <li key={r.id} className="py-2"><p><b className="font-medium">{r.acao.replace(/_/g, " ")}</b> <span className="break-all text-muted-foreground">{r.alvo}</span></p><p className="text-xs text-muted-foreground">{r.adm ?? "conta removida"} · {quando(r.created_at)}</p></li>)}
        </ul>
      )}
    </div>
  );
}
