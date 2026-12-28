import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, getRouteApi } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, LogOut } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avaliar } from "./avaliar";
import { CaptchaInvisivel, type CaptchaRef } from "@/components/captcha-invisivel";
import { confirmarCodigo, minhasReservas, pedirCodigo, type ReservaCliente } from "@/lib/conta-cliente.functions";
import { formatarTelefone } from "@/lib/telefone";
import { useTenant } from "@/lib/tenant";

const rota = getRouteApi("/b/$slug");
const chave = (slug: string) => `marrqa-conta-${slug}`;
const STATUS: Record<string, string> = { pendente: "Aguardando confirmação", confirmado: "Confirmado", concluido: "Concluído", cancelado: "Cancelado", nao_compareceu: "Não compareceu" };

function guardada(slug: string) {
  try { return localStorage.getItem(chave(slug)); } catch { return null; }
}

export function ContaCliente() {
  const { barbearia } = useTenant();
  const slug = barbearia.slug;
  const [sessao, setSessao] = useState<string | null>(null);
  useEffect(() => setSessao(guardada(slug)), [slug]);
  const trocar = (s: string | null) => {
    try { if (s) localStorage.setItem(chave(slug), s); else localStorage.removeItem(chave(slug)); } catch { /* sem armazenamento */ }
    setSessao(s);
  };
  return sessao ? <Reservas sessao={sessao} sair={() => trocar(null)} /> : <Entrar aoEntrar={trocar} />;
}

function Entrar({ aoEntrar }: { aoEntrar: (s: string) => void }) {
  const { barbearia } = useTenant();
  const { catalogo } = rota.useLoaderData();
  const captcha = useRef<CaptchaRef>(null);
  const [telefone, setTelefone] = useState("");
  const [codigo, setCodigo] = useState("");
  const [etapa, setEtapa] = useState<"telefone" | "codigo">("telefone");
  const [ocupado, setOcupado] = useState(false);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setOcupado(true);
    try {
      if (etapa === "telefone") {
        const r = await pedirCodigo({ data: { slug: barbearia.slug, telefone, captcha: (await captcha.current?.obterToken()) ?? "" } });
        if (!r.ok) toast.error(r.erro);
        else setEtapa("codigo");
      } else {
        const r = await confirmarCodigo({ data: { slug: barbearia.slug, telefone, codigo } });
        if (!r.ok) toast.error(r.erro);
        else aoEntrar(r.sessao);
      }
    } catch {
      toast.error("Confira o número e tente de novo.");
    } finally {
      setOcupado(false);
    }
  };

  return (
    <form onSubmit={enviar} className="mx-auto max-w-sm space-y-3 rounded-3xl border border-border bg-card p-6 text-left shadow-[var(--shadow-soft)]">
      <h2 className="font-display text-lg font-semibold">Minhas reservas</h2>
      {etapa === "telefone" ? (
        <>
          <label htmlFor="conta-tel" className="block text-sm text-muted-foreground">Entre com o WhatsApp que você usa para agendar.</label>
          <Input id="conta-tel" type="tel" inputMode="tel" autoComplete="tel" required minLength={10} placeholder="(85) 99999-0000" value={telefone} onChange={(e) => setTelefone(e.target.value)} />
        </>
      ) : (
        <>
          <label htmlFor="conta-codigo" className="block text-sm text-muted-foreground">Se este número já agendou aqui, o código chega no WhatsApp em instantes.</label>
          <Input id="conta-codigo" inputMode="numeric" autoComplete="one-time-code" required pattern="\d{6}" maxLength={6} placeholder="000000" className="text-center text-lg tracking-[0.4em]" value={codigo} onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ""))} />
        </>
      )}
      <Button type="submit" className="w-full rounded-full" disabled={ocupado}>{ocupado ? "Aguarde…" : etapa === "telefone" ? "Receber código" : "Entrar"}</Button>
      {etapa === "codigo" && (
        <button type="button" className="w-full text-center text-xs text-muted-foreground underline" onClick={() => { setEtapa("telefone"); setCodigo(""); }}>Trocar o número ou pedir outro código</button>
      )}
      <CaptchaInvisivel ref={captcha} siteKey={catalogo.captchaSiteKey} />
    </form>
  );
}

function Reservas({ sessao, sair }: { sessao: string; sair: () => void }) {
  const { barbearia } = useTenant();
  const cache = useQueryClient();
  const q = useQuery({
    queryKey: ["minhas-reservas", barbearia.slug, sessao],
    queryFn: () => minhasReservas({ data: { slug: barbearia.slug, sessao } }),
  });
  const expirada = q.data && !q.data.ok && q.data.expirada;
  useEffect(() => { if (expirada) sair(); }, [expirada, sair]);

  if (q.isPending) return <p className="text-sm text-muted-foreground">Carregando suas reservas…</p>;
  if (!q.data?.ok) {
    return (
      <div className="text-sm text-muted-foreground">
        <p role="alert">Não conseguimos carregar suas reservas.</p>
        <Button variant="outline" className="mt-3 rounded-full" onClick={() => q.refetch()}>Tentar de novo</Button>
      </div>
    );
  }
  const proximas = q.data.reservas.filter((r) => r.token).reverse();
  const historico = q.data.reservas.filter((r) => !r.token);
  return (
    <div className="mx-auto max-w-md text-left">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{formatarTelefone(q.data.telefone)}</p>
        <Button variant="ghost" size="sm" onClick={() => { cache.removeQueries({ queryKey: ["minhas-reservas"] }); sair(); }}><LogOut className="mr-1.5 h-4 w-4" /> Sair</Button>
      </div>
      <Lista titulo="Próximas" vazio="Nenhuma reserva marcada." reservas={proximas} sessao={sessao} aoAvaliar={() => q.refetch()} />
      <Lista titulo="Histórico" vazio="Ainda não há atendimentos anteriores." reservas={historico} sessao={sessao} aoAvaliar={() => q.refetch()} />
    </div>
  );
}

function Lista({ titulo, vazio, reservas, sessao, aoAvaliar }: { titulo: string; vazio: string; reservas: ReservaCliente[]; sessao: string; aoAvaliar: () => void }) {
  const { barbearia } = useTenant();
  const quando = new Intl.DateTimeFormat("pt-BR", { timeZone: barbearia.fuso ?? "America/Fortaleza", dateStyle: "short", timeStyle: "short" });
  return (
    <section className="mt-5">
      <h2 className="font-display text-lg font-semibold">{titulo}</h2>
      {reservas.length === 0 && <p className="mt-2 text-sm text-muted-foreground">{vazio}</p>}
      <ul className="mt-2 space-y-2">
        {reservas.map((r) => (
          <li key={r.id} className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-start justify-between gap-3">
              <p className="min-w-0 text-sm font-medium">{r.servico ?? "Atendimento"}</p>
              <p className="shrink-0 text-sm font-semibold">R$ {Number(r.total).toFixed(2).replace(".", ",")}</p>
            </div>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
              <CalendarDays className="h-3.5 w-3.5" /> {quando.format(new Date(r.inicio))}
              {r.profissional && ` · ${r.profissional}`}
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-full bg-muted px-2.5 py-1 text-xs">{STATUS[r.status] ?? r.status}</span>
              {r.token ? (
                <Button asChild size="sm" variant="outline" className="rounded-full">
                  <Link to="/agendamento/$token" params={{ token: r.token }}>Remarcar ou cancelar</Link>
                </Button>
              ) : (
                <Button asChild size="sm" variant="outline" className="rounded-full">
                  <Link to="/b/$slug" params={{ slug: barbearia.slug }} search={r.servico_id ? { servico: r.servico_id } : {}}>Agendar de novo</Link>
                </Button>
              )}
            </div>
            {r.pode_avaliar && <Avaliar slug={barbearia.slug} sessao={sessao} agendamento={r.id} aoEnviar={aoAvaliar} />}
          </li>
        ))}
      </ul>
    </section>
  );
}
