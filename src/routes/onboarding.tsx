import { Logo } from "@/components/logo";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Check, PartyPopper, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useSessao } from "@/lib/auth";
import { termos, type Segmento } from "@/lib/segmentos";
import { SeletorSegmento } from "@/components/seletor-segmento";
import { UploadFoto } from "@/components/painel/upload-foto";

const HOST = ((import.meta.env["VITE_APP_URL"] as string | undefined) ?? "").replace(/^https?:\/\//, "");

export const Route = createFileRoute("/onboarding")({
  head: () => ({
    meta: [
      { title: "Criar meu estabelecimento — Marrqá" },
      {
        name: "description",
        content:
          "Cadastre seu estabelecimento, equipe, serviços e produtos em poucos minutos e ative sua página de agendamento.",
      },
      { property: "og:title", content: "Criar meu estabelecimento — Marrqá" },
      {
        property: "og:description",
        content: "Cadastro guiado do estabelecimento, equipe, serviços e produtos.",
      },
    ],
  }),
  component: Onboarding,
});

const passos = ["Negócio", "Equipe", "Serviços", "Produtos", "Pronto"];

interface Linha {
  a: string;
  b: string;
  c: string;
}

function Onboarding() {
  const navigate = useNavigate();
  const { user, carregando } = useSessao();
  const [passo, setPasso] = useState(0);
  const [nome, setNome] = useState("");
  const [slug, setSlug] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [endereco, setEndereco] = useState("");
  const [cor, setCor] = useState("oklch(0.74 0.17 55)");
  const [logo, setLogo] = useState("");
  const [equipe, setEquipe] = useState<Linha[]>([{ a: "", b: "", c: "" }]);
  const [servicos, setServicos] = useState<Linha[]>([{ a: "", b: "", c: "" }]);
  const [produtos, setProdutos] = useState<Linha[]>([{ a: "", b: "", c: "" }]);
  const [salvando, setSalvando] = useState(false);
  const [segmento, setSegmento] = useState<Segmento>("barbearia");
  const [segmentoOutro, setSegmentoOutro] = useState("");
  const t = termos(segmento);
  const escolherSegmento = (s: Segmento) => {
    setSegmento(s);
    // Sugere serviços do segmento só se a lista ainda estiver vazia.
    setServicos((atual) =>
      atual.some((l) => l.a.trim())
        ? atual
        : termos(s).sugestoes.map((x) => ({ a: x.nome, b: String(x.duracao), c: String(x.preco) })).concat(termos(s).sugestoes.length ? [] : [{ a: "", b: "", c: "" }]),
    );
  };

  useEffect(() => {
    if (!carregando && !user) {
      navigate({ to: "/auth", search: { modo: "criar" }, replace: true });
    }
  }, [carregando, user, navigate]);

  const finalizar = async () => {
    if (!user) return;
    if (!nome.trim() || !slug.trim()) {
      toast.error("Informe o nome e o endereço do link do seu negócio.");
      setPasso(0);
      return;
    }
    setSalvando(true);
    try {
      const { data: criada, error } = await supabase
        .from("barbearias")
        .insert({
          owner_id: user.id,
          nome: nome.trim(),
          slug: slug.trim(),
          logo: logo || nome.trim().slice(0, 2).toUpperCase(),
          banner: "",
          cor_destaque: cor,
          endereco: endereco.trim(),
          whatsapp: whatsapp.trim(),
          segmento,
          segmento_outro: segmentoOutro.trim() || null,
        })
        .select("id")
        .single();
      if (error) throw error;

      const bid = criada.id;
      // Grade inicial de atendimento (editável em Horários): seg a sáb, 09h–19h.
      const horariosPadrao = [1, 2, 3, 4, 5, 6].map((dia_semana) => ({
        barbearia_id: bid,
        dia_semana,
        inicio: "09:00",
        fim: "19:00",
        intervalo: 30,
        ativo: true,
      }));
      await supabase.from("horarios").insert(horariosPadrao);
      const barbeiros = equipe
        .filter((l) => l.a.trim())
        .map((l) => ({
          barbearia_id: bid,
          nome: l.a.trim(),
          especialidades: l.b ? l.b.split(",").map((s) => s.trim()).filter(Boolean) : [],
          horarios: l.c.trim(),
        }));
      const servicosNovos = servicos
        .filter((l) => l.a.trim())
        .map((l) => ({
          barbearia_id: bid,
          nome: l.a.trim(),
          duracao: Number(l.b) || 30,
          preco: Number(l.c) || 0,
        }));
      const produtosNovos = produtos
        .filter((l) => l.a.trim())
        .map((l) => ({
          barbearia_id: bid,
          nome: l.a.trim(),
          preco: Number(l.b) || 0,
          estoque: Number(l.c) || 0,
        }));

      if (barbeiros.length) await supabase.from("barbeiros").insert(barbeiros);
      if (servicosNovos.length) await supabase.from("servicos").insert(servicosNovos);
      if (produtosNovos.length) await supabase.from("produtos").insert(produtosNovos);

      setPasso(4);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Não foi possível salvar";
      toast.error(
        msg.includes("duplicate") ? "Esse endereço de link já está em uso." : msg,
      );
    } finally {
      setSalvando(false);
    }
  };

  const cores = [
    "oklch(0.74 0.17 55)",
    "oklch(0.66 0.15 250)",
    "oklch(0.68 0.14 155)",
    "oklch(0.62 0.2 20)",
    "oklch(0.55 0.13 300)",
  ];

  return (
    <div
      className="min-h-screen bg-background font-sans"
      style={{ ["--brand" as string]: cor }}
    >
      <header className="border-b border-border/60">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-4">
          <Link to="/" className="flex items-center gap-2 font-display font-bold">
            <Logo className="h-7 w-7" /> Marrqá
          </Link>
          <span className="text-sm text-muted-foreground">
            Passo {Math.min(passo + 1, passos.length)} de {passos.length}
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-5 py-10">
        <div className="mb-8 flex gap-2">
          {passos.map((p, i) => (
            <div key={p} className="flex-1">
              <div
                className={`h-1.5 rounded-full ${i <= passo ? "bg-brand" : "bg-muted"}`}
              />
              <p className="mt-2 hidden text-xs text-muted-foreground sm:block">{p}</p>
            </div>
          ))}
        </div>

        {passo === 0 && (
          <Section titulo="Dados do negócio" sub="Isso vira a identidade da sua página pública.">
            <div className="grid gap-4 sm:grid-cols-2">
            <Campo label="Tipo de negócio">
              <SeletorSegmento valor={segmento} outro={segmentoOutro} onChange={(v) => escolherSegmento(v)} onOutro={setSegmentoOutro} />
            </Campo>

              <Campo label="Nome do negócio">
                <Input
                  value={nome}
                  placeholder="Navalha & Co."
                  onChange={(e) => {
                    setNome(e.target.value);
                    setSlug(
                      e.target.value
                        .toLowerCase()
                        .normalize("NFD")
                        .replace(/[^a-z0-9\s]/g, "")
                        .trim()
                        .replace(/\s+/g, "-"),
                    );
                  }}
                />
              </Campo>
              <Campo label="Endereço do link">
                <div className="flex items-center gap-1 rounded-xl border border-input bg-card px-3">
                  <span className="text-sm text-muted-foreground">{HOST}/b/</span>
                  <Input
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    className="border-0 px-0 shadow-none focus-visible:ring-0"
                    placeholder="meu-negocio"
                  />
                </div>
              </Campo>
              <UploadFoto pasta="logos" label="Logo (opcional)" valor={logo} onChange={setLogo} />
              <Campo label="WhatsApp">
                <Input
                  placeholder="(85) 99999-0000"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                />
              </Campo>
              <Campo label="Endereço">
                <Input
                  placeholder="Rua, número — cidade"
                  value={endereco}
                  onChange={(e) => setEndereco(e.target.value)}
                />
              </Campo>
              <Campo label="Logo (upload simulado)">
                <div className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                  Arraste uma imagem quadrada
                </div>
              </Campo>
              <Campo label="Banner (upload simulado)">
                <div className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                  Arraste uma imagem 16:9
                </div>
              </Campo>
            </div>
            <div className="mt-6">
              <Label className="text-sm">Cor de destaque</Label>
              <div className="mt-2 flex gap-3">
                {cores.map((c) => (
                  <button
                    key={c}
                    onClick={() => setCor(c)}
                    aria-label={`Cor ${c}`}
                    className={`h-9 w-9 rounded-full border-2 ${
                      cor === c ? "border-foreground" : "border-transparent"
                    }`}
                    style={{ background: c }}
                  />
                ))}
              </div>
            </div>
          </Section>
        )}

        {passo === 1 && (
          <Section titulo="Equipe" sub={`Adicione os ${t.profissionais}. Cada um ganha um perfil na vitrine.`}>
            <Repetidor
              linhas={equipe}
              setLinhas={setEquipe}
              labels={["Nome", "Especialidades", "Horário"]}
              placeholders={["Rafa Mendes", "Degradê, navalhado", "Seg a Sáb · 09h–19h"]}
            />
          </Section>
        )}

        {passo === 2 && (
          <Section titulo="Serviços" sub="Nome, duração em minutos e preço.">
            <Repetidor
              linhas={servicos}
              setLinhas={setServicos}
              labels={["Serviço", "Duração (min)", "Preço (R$)"]}
              placeholders={[t.exemploServico, "40", "55"]}
            />
          </Section>
        )}

        {passo === 3 && (
          <Section titulo="Produtos" sub="O que você vende junto com o serviço.">
            <Repetidor
              linhas={produtos}
              setLinhas={setProdutos}
              labels={["Produto", "Preço (R$)", "Estoque"]}
              placeholders={["Pomada modeladora", "49", "20"]}
            />
          </Section>
        )}

        {passo === 4 && (
          <div className="rounded-3xl border border-border bg-card p-10 text-center shadow-[var(--shadow-soft)]">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-soft">
              <PartyPopper className="h-6 w-6" />
            </span>
            <h2 className="mt-5 font-display text-2xl font-bold">
              {nome || "Seu negócio"} está no ar!
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Seu teste grátis começou. A cobrança ainda não está ativada.
            </p>
            <p className="mt-4 rounded-xl bg-muted px-4 py-3 font-mono text-sm">
              {HOST}/b/{slug || "meu-negocio"}
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <Button className="rounded-full" onClick={() => navigate({ to: "/painel" })}>
                Ir para o painel <ArrowRight className="ml-1 h-4 w-4" />
              </Button>
              <Button asChild variant="outline" className="rounded-full">
                <Link to="/b/$slug" params={{ slug: slug || "meu-negocio" }}>
                  Ver página pública
                </Link>
              </Button>
            </div>
          </div>
        )}

        {passo < 4 && (
          <div className="mt-8 flex justify-between">
            <Button
              variant="ghost"
              disabled={passo === 0}
              onClick={() => setPasso((p) => p - 1)}
            >
              <ArrowLeft className="mr-1 h-4 w-4" /> Voltar
            </Button>
            <Button
              className="rounded-full"
              disabled={salvando}
              onClick={() => (passo === 3 ? finalizar() : setPasso((p) => p + 1))}
            >
              {passo === 3 ? (salvando ? "Salvando…" : "Finalizar") : "Continuar"}
              {passo === 3 ? (
                <Check className="ml-1 h-4 w-4" />
              ) : (
                <ArrowRight className="ml-1 h-4 w-4" />
              )}
            </Button>
          </div>
        )}
      </main>
    </div>
  );
}

function Section({
  titulo,
  sub,
  children,
}: {
  titulo: string;
  sub: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-3xl border border-border bg-card p-7 shadow-[var(--shadow-soft)]">
      <h1 className="font-display text-2xl font-bold tracking-tight">{titulo}</h1>
      <p className="mt-1 mb-6 text-sm text-muted-foreground">{sub}</p>
      {children}
    </div>
  );
}

function Campo({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-sm">{label}</Label>
      {children}
    </div>
  );
}

function Repetidor({
  linhas,
  setLinhas,
  labels,
  placeholders,
}: {
  linhas: Linha[];
  setLinhas: (l: Linha[]) => void;
  labels: string[];
  placeholders: string[];
}) {
  const set = (i: number, k: keyof Linha, v: string) =>
    setLinhas(linhas.map((l, idx) => (idx === i ? { ...l, [k]: v } : l)));

  return (
    <div className="space-y-4">
      {linhas.map((l, i) => (
        <div key={i} className="flex items-end gap-3">
          <div className="grid flex-1 gap-3 sm:grid-cols-3">
            {(["a", "b", "c"] as const).map((k, ki) => (
              <Campo key={k} label={labels[ki] ?? ""}>
                <Input
                  value={l[k]}
                  placeholder={placeholders[ki]}
                  onChange={(e) => set(i, k, e.target.value)}
                />
              </Campo>
            ))}
          </div>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Remover"
            onClick={() => setLinhas(linhas.filter((_, idx) => idx !== i))}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      ))}
      <Button
        variant="outline"
        className="rounded-full"
        onClick={() => setLinhas([...linhas, { a: "", b: "", c: "" }])}
      >
        <Plus className="mr-1 h-4 w-4" /> Adicionar
      </Button>
    </div>
  );
}