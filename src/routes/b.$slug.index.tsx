import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import {
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock,
  Flame,
  Sparkles,
  Star,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { brl, horariosDisponiveis } from "@/lib/mock-data";
import { useTenant } from "@/lib/tenant";

export const Route = createFileRoute("/b/$slug/")({
  head: ({ params }) => ({
    meta: [
      { title: `Agendar horário — ${params.slug}` },
      {
        name: "description",
        content:
          "Escolha seu barbeiro, o serviço e o horário. Leve também os produtos que o barbeiro usa.",
      },
      { property: "og:title", content: "Agende seu horário" },
      {
        property: "og:description",
        content: "Escolha barbeiro, serviço e horário em menos de um minuto.",
      },
    ],
  }),
  component: Agendar,
});

function Agendar() {
  const { barbeiros, servicos, produtos, criarAgendamento } = useTenant();
  const [barbeiro, setBarbeiro] = useState<string>("qualquer");
  const [servico, setServico] = useState<string | null>(null);
  const [produto, setProduto] = useState<string | null>(null);
  const [hora, setHora] = useState<string | null>(null);
  const [nome, setNome] = useState("");
  const [zap, setZap] = useState("");
  const [confirmado, setConfirmado] = useState(false);

  const srv = servicos.find((s) => s.id === servico);
  const prd = produtos.find((p) => p.id === produto);
  const sugeridos = servico
    ? produtos.filter((p) => p.servicos_relacionados.includes(servico))
    : [];
  const total = (srv?.preco ?? 0) + (prd ? prd.preco - 10 : 0);
  const ocupacao = 62;

  if (confirmado) {
    return (
      <div className="rounded-3xl border border-border bg-card p-8 text-center shadow-[var(--shadow-soft)]">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-soft">
          <CheckCircle2 className="h-7 w-7" />
        </span>
        <h2 className="mt-5 font-display text-2xl font-bold">Horário confirmado!</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {nome}, te esperamos quarta-feira às {hora}.
        </p>
        <div className="mt-6 space-y-2 rounded-2xl bg-muted p-5 text-left text-sm">
          <Linha k="Serviço" v={srv?.nome ?? "—"} />
          <Linha
            k="Barbeiro"
            v={barbeiro === "qualquer" ? "Qualquer disponível" : barbeiros.find((b) => b.id === barbeiro)?.nome ?? "—"}
          />
          <Linha k="Horário" v={`Qua 12/08 · ${hora}`} />
          {prd && <Linha k="Produto" v={prd.nome} />}
          <Linha k="Total" v={brl(total)} />
        </div>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Button className="rounded-full" onClick={() => toast.success("Evento adicionado (mock)")}>
            <CalendarPlus className="mr-1.5 h-4 w-4" /> Adicionar ao calendário
          </Button>
          <Button variant="outline" className="rounded-full" onClick={() => setConfirmado(false)}>
            Novo agendamento
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center gap-2 rounded-2xl border border-border bg-card p-4 text-sm">
        <Flame className="h-4 w-4 text-brand" />
        <span className="font-medium">
          {ocupacao > 70 ? "Hoje está quase lotado" : "Hoje está tranquilo"}
        </span>
        <span className="text-muted-foreground">· {ocupacao}% da agenda ocupada</span>
      </div>

      <section>
        <Titulo n={1} texto="Escolha o barbeiro" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <button
            onClick={() => setBarbeiro("qualquer")}
            className={`rounded-2xl border p-4 text-left transition-colors ${
              barbeiro === "qualquer" ? "border-brand bg-brand-soft" : "border-border bg-card"
            }`}
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
              <Sparkles className="h-5 w-5" />
            </span>
            <p className="mt-2 text-sm font-medium">Qualquer disponível</p>
            <p className="text-xs text-muted-foreground">Mais horários</p>
          </button>
          {barbeiros.map((b) => (
            <button
              key={b.id}
              onClick={() => setBarbeiro(b.id)}
              className={`rounded-2xl border p-4 text-left transition-colors ${
                barbeiro === b.id ? "border-brand bg-brand-soft" : "border-border bg-card"
              }`}
            >
              <img
                src={b.foto}
                alt={b.nome}
                loading="lazy"
                width={48}
                height={48}
                className="h-12 w-12 rounded-full object-cover"
              />
              <p className="mt-2 truncate text-sm font-medium">{b.nome}</p>
              <p className="flex items-center gap-1 text-xs text-muted-foreground">
                <Star className="h-3 w-3 fill-brand text-brand" /> {b.avaliacao} ·{" "}
                {b.especialidades[0]}
              </p>
            </button>
          ))}
        </div>
        {barbeiro !== "qualquer" && (
          <div className="mt-3 flex gap-2 overflow-x-auto">
            {barbeiros
              .find((b) => b.id === barbeiro)
              ?.portfolio.map((f) => (
                <img
                  key={f}
                  src={f}
                  alt="Trabalho do barbeiro"
                  loading="lazy"
                  width={120}
                  height={120}
                  className="h-24 w-24 shrink-0 rounded-xl object-cover"
                />
              ))}
          </div>
        )}
      </section>

      <section>
        <Titulo n={2} texto="Escolha o serviço" />
        <div className="space-y-3">
          {servicos.map((s) => (
            <button
              key={s.id}
              onClick={() => setServico(s.id)}
              className={`flex w-full items-center gap-4 rounded-2xl border p-4 text-left transition-colors ${
                servico === s.id ? "border-brand bg-brand-soft" : "border-border bg-card"
              }`}
            >
              <div className="min-w-0 flex-1">
                <p className="font-medium">{s.nome}</p>
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Clock className="h-3 w-3" /> {s.duracao} min · {s.categoria}
                </p>
              </div>
              <span className="font-display font-semibold">{brl(s.preco)}</span>
              {servico === s.id && <Check className="h-4 w-4" />}
            </button>
          ))}
        </div>
      </section>

      {sugeridos.length > 0 && (
        <section>
          <Titulo n={3} texto="Leve também (combo com desconto)" />
          <div className="grid gap-3 sm:grid-cols-2">
            {sugeridos.map((p) => (
              <button
                key={p.id}
                onClick={() => setProduto(produto === p.id ? null : p.id)}
                className={`flex items-center gap-3 rounded-2xl border p-3 text-left transition-colors ${
                  produto === p.id ? "border-brand bg-brand-soft" : "border-border bg-card"
                }`}
              >
                <img
                  src={p.foto}
                  alt={p.nome}
                  loading="lazy"
                  width={64}
                  height={64}
                  className="h-16 w-16 rounded-xl object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{p.nome}</p>
                  <p className="truncate text-xs text-muted-foreground">{p.descricao}</p>
                  <p className="mt-1 text-sm">
                    <span className="font-semibold">{brl(p.preco - 10)}</span>{" "}
                    <span className="text-xs text-muted-foreground line-through">
                      {brl(p.preco)}
                    </span>
                  </p>
                </div>
                <Badge className="bg-brand text-brand-foreground">-R$10</Badge>
              </button>
            ))}
          </div>
        </section>
      )}

      <section>
        <Titulo n={sugeridos.length > 0 ? 4 : 3} texto="Escolha o horário" />
        <p className="mb-3 text-sm text-muted-foreground">Quarta-feira, 12 de agosto</p>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {horariosDisponiveis.map((h) => (
            <button
              key={h.hora}
              onClick={() => setHora(h.hora)}
              className={`rounded-xl border px-2 py-2.5 text-sm transition-colors ${
                hora === h.hora ? "border-brand bg-brand text-brand-foreground" : "border-border bg-card"
              }`}
            >
              {h.hora}
              <span
                className={`mx-auto mt-1 block h-1 w-6 rounded-full ${
                  h.ocupacao === "livre" ? "bg-success" : "bg-warning"
                }`}
              />
            </button>
          ))}
        </div>
        <p className="mt-3 flex gap-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span className="h-1 w-4 rounded-full bg-success" /> tranquilo
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-1 w-4 rounded-full bg-warning" /> quase cheio
          </span>
        </p>
      </section>

      <section className="rounded-3xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
        <h2 className="font-display text-lg font-semibold">Resumo</h2>
        <div className="mt-4 space-y-2 text-sm">
          <Linha k="Serviço" v={srv ? `${srv.nome} · ${brl(srv.preco)}` : "Selecione"} />
          <Linha
            k="Barbeiro"
            v={barbeiro === "qualquer" ? "Qualquer disponível" : barbeiros.find((b) => b.id === barbeiro)?.nome ?? "—"}
          />
          <Linha k="Horário" v={hora ?? "Selecione"} />
          {prd && <Linha k="Produto" v={`${prd.nome} · ${brl(prd.preco - 10)}`} />}
          <div className="flex justify-between border-t border-border pt-3 font-display text-lg font-bold">
            <span>Total</span>
            <span>{brl(total)}</span>
          </div>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Seu nome</Label>
            <Input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="João Pedro" />
          </div>
          <div className="space-y-1.5">
            <Label>WhatsApp</Label>
            <Input value={zap} onChange={(e) => setZap(e.target.value)} placeholder="(85) 99999-0000" />
          </div>
        </div>
        <Button
          className="mt-5 w-full rounded-full"
          size="lg"
          disabled={!srv || !hora || !nome}
          onClick={() => {
            criarAgendamento({
              cliente: nome,
              barbeiro_id:
                barbeiro === "qualquer" ? barbeiros[0]?.id ?? "" : barbeiro,
              servico_id: srv!.id,
              ...(prd ? { produto_id: prd.id } : {}),
              data_hora: `2026-08-12T${hora}`,
              status: "pendente",
              total,
            });
            setConfirmado(true);
          }}
        >
          Confirmar agendamento
        </Button>
        <p className="mt-2 text-center text-xs text-muted-foreground">
          Sem cadastro. Você recebe a confirmação no WhatsApp.
        </p>
      </section>
    </div>
  );
}

function Titulo({ n, texto }: { n: number; texto: string }) {
  return (
    <h2 className="mb-3 flex items-center gap-2 font-display text-lg font-semibold">
      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand text-xs text-brand-foreground">
        {n}
      </span>
      {texto}
    </h2>
  );
}

function Linha({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-muted-foreground">{k}</span>
      <span className="text-right font-medium">{v}</span>
    </div>
  );
}