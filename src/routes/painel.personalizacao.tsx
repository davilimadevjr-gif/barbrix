import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ExternalLink, Star } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/painel/page-header";
import { Campo } from "@/components/painel/form-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { UploadFoto } from "@/components/painel/upload-foto";
import { useTenant } from "@/lib/tenant";
import { SeletorSegmento } from "@/components/seletor-segmento";
import { MODULOS, modulosAtivos, modulosPadrao } from "@/lib/modulos";
import { FUSO_PADRAO, FUSOS_BR } from "@/lib/tipos";
import { LogoBarbearia } from "@/components/logo-barbearia";
import { IconesRedes } from "@/components/redes-sociais";
import { REDES, normalizarRedes, type RedesSociais } from "@/lib/redes";
import { resolverLocalizacao } from "@/lib/localizacao.functions";
import { LocalizacaoBarbearia } from "@/components/localizacao-barbearia";

export const Route = createFileRoute("/painel/personalizacao")({
  head: () => ({
    meta: [
      { title: "Personalização — Operah" },
      {
        name: "description",
        content:
          "Ajuste logo, banner e cor de destaque e veja o resultado ao vivo na página pública.",
      },
      { property: "og:title", content: "Personalização — Operah" },
      { property: "og:description", content: "Logo, banner e cor de destaque do estabelecimento." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Personalizacao,
});

const cores = [
  "oklch(0.74 0.17 55)",
  "oklch(0.66 0.15 250)",
  "oklch(0.68 0.14 155)",
  "oklch(0.62 0.2 20)",
  "oklch(0.55 0.13 300)",
];

function Personalizacao() {
  const { barbearia, barbeiros, salvarBarbearia } = useTenant();
  const localizar = useServerFn(resolverLocalizacao);
  const [salvando, setSalvando] = useState(false);
  const [localizacaoErro, setLocalizacaoErro] = useState("");
  const [form, setForm] = useState({
    nome: barbearia.nome,
    slug: barbearia.slug,
    logo: barbearia.logo,
    banner: barbearia.banner,
    endereco: barbearia.endereco,
    google_place_id: barbearia.google_place_id ?? "",
    localizacao_endereco: barbearia.localizacao_endereco ?? "",
    whatsapp: barbearia.whatsapp,
    cor_destaque: barbearia.cor_destaque,
    fuso: barbearia.fuso ?? FUSO_PADRAO,
    segmento: barbearia.segmento ?? "barbearia",
    segmento_outro: barbearia.segmento_outro ?? "",
  });
  const inicial = (barbearia.redes_sociais ?? {}) as RedesSociais;
  const [redes, setRedes] = useState<RedesSociais>({ ...inicial, outro: inicial.outro ?? { nome: "", url: "" } });
  const { redes: redesOk, erros: errosRedes } = normalizarRedes(redes);
  const [modulos, setModulos] = useState<string[]>(modulosAtivos(barbearia.segmento, barbearia.modulos));
  const [maxAbertos, setMaxAbertos] = useState(barbearia.max_agendamentos_abertos ?? 2);

  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <div style={{ ["--brand" as string]: form.cor_destaque }}>
      <PageHeader
        titulo="Personalização"
        sub="O que você mudar aqui aparece na sua página pública."
        acao={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="rounded-full" asChild>
              <Link to="/b/$slug" params={{ slug: barbearia.slug }}>
                <ExternalLink className="mr-1.5 h-4 w-4" /> Ver página pública
              </Link>
            </Button>
            <Button
              className="rounded-full"
              disabled={salvando}
              onClick={async () => {
                try {
                if (Object.keys(errosRedes).length) {
                  toast.error("Corrija os links das redes sociais antes de salvar.");
                  return;
                }
                setSalvando(true);
                setLocalizacaoErro("");
                let local = { google_place_id: form.google_place_id || null, localizacao_endereco: form.localizacao_endereco || null };
                if (form.endereco.trim() && (form.endereco.trim() !== form.localizacao_endereco || !form.google_place_id)) {
                  try {
                    const r = await localizar({ data: { endereco: form.endereco.trim() } });
                    local = { google_place_id: r.placeId, localizacao_endereco: r.endereco };
                  } catch (e) {
                    setLocalizacaoErro(e instanceof Error ? e.message : "Não foi possível confirmar o endereço no mapa.");
                    local = { google_place_id: null, localizacao_endereco: null };
                  }
                } else if (!form.endereco.trim()) local = { google_place_id: null, localizacao_endereco: null };
                await salvarBarbearia({
                  ...form,
                  ...local,
                  endereco: form.endereco.trim(),
                  redes_sociais: redesOk,
                  modulos,
                  segmento_outro: form.segmento === "outros" && form.segmento_outro.trim() ? form.segmento_outro.trim() : null,
                  max_agendamentos_abertos: Math.min(20, Math.max(1, maxAbertos)),
                  slug: form.slug
                    .toLowerCase()
                    .normalize("NFD")
                    .replace(/[\u0300-\u036f]/g, "")
                    .replace(/[^a-z0-9]+/g, "-")
                    .replace(/^-|-$/g, ""),
                });
                setForm(f => ({ ...f, google_place_id: local.google_place_id ?? "", localizacao_endereco: local.localizacao_endereco ?? "" }));
                toast.success("Personalização salva");
                } catch (e) {
                  const m = e instanceof Error ? e.message : "";
                  toast.error(m.includes("duplicate") ? "Esse link já está em uso." : m || "Não foi possível salvar");
                } finally { setSalvando(false); }
              }}
            >
              {salvando ? "Salvando..." : "Salvar alterações"}
            </Button>
          </div>
        }
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-5 rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
          <Campo label="Nome exibido">
            <Input value={form.nome} onChange={(e) => set("nome", e.target.value)} />
          </Campo>
          <Campo label="Link público">
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">operah.com/b/</span>
              <Input value={form.slug} onChange={(e) => set("slug", e.target.value)} />
            </div>
          </Campo>
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo label="Endereço">
              <Input aria-label="Endereço do estabelecimento" maxLength={300} placeholder="Rua, número, bairro, cidade e CEP" value={form.endereco} onChange={(e) => setForm(f => ({ ...f, endereco: e.target.value, google_place_id: "", localizacao_endereco: "" }))} />
            </Campo>
            <Campo label="WhatsApp">
              <Input value={form.whatsapp} onChange={(e) => set("whatsapp", e.target.value)} />
            </Campo>
          </div>
          {localizacaoErro && <p role="alert" className="text-sm text-destructive">Endereço salvo, mas o mapa não foi confirmado: {localizacaoErro}</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <UploadFoto
                pasta="logos"
                label="Logo (imagem)"
                valor={/^https?:/.test(form.logo) ? form.logo : ""}
                onChange={(url) => set("logo", url)}
              />
              {/^https?:/.test(form.logo) ? (
                <button
                  type="button"
                  className="text-xs text-muted-foreground underline"
                  onClick={() => set("logo", form.nome.slice(0, 2).toUpperCase())}
                >
                  Usar iniciais no lugar da imagem
                </button>
              ) : (
                <Input
                  aria-label="Iniciais da logo"
                  maxLength={3}
                  value={form.logo}
                  onChange={(e) => set("logo", e.target.value.toUpperCase())}
                />
              )}
            </div>
            <UploadFoto
              pasta="banners"
              label="Banner"
              formato="larga"
              valor={form.banner}
              onChange={(url) => set("banner", url)}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo label="Tipo de negócio">
              <SeletorSegmento valor={form.segmento} outro={form.segmento_outro} onChange={(v) => set("segmento", v)} onOutro={(v) => set("segmento_outro", v)} />
            </Campo>
            <Campo label="Partes do menu">
              <div className="space-y-2 rounded-md border border-input p-3">
                {MODULOS.map((m) => (
                  <label key={m.id} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={modulos.includes(m.id)} onChange={(e) => setModulos((l) => (e.target.checked ? [...l, m.id] : l.filter((x) => x !== m.id)))} />
                    {m.rotulo}
                  </label>
                ))}
                <button type="button" className="text-xs text-muted-foreground underline" onClick={() => setModulos(modulosPadrao(form.segmento))}>
                  Usar o padrão do tipo de negócio
                </button>
              </div>
            </Campo>
            <Campo label="Fuso horário">
              <select
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={form.fuso}
                onChange={(e) => set("fuso", e.target.value)}
              >
                {FUSOS_BR.map((f) => (
                  <option key={f} value={f}>
                    {f.replace("America/", "").replace("_", " ")}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo label="Agendamentos em aberto por WhatsApp">
              <Input
                type="number"
                min={1}
                max={20}
                value={maxAbertos}
                onChange={(e) => setMaxAbertos(Number(e.target.value) || 1)}
              />
            </Campo>
          </div>
          <div>
            <Label>Cor de destaque</Label>
            <div className="mt-2 flex gap-3">
              {cores.map((c) => (
                <button
                  key={c}
                  aria-label={`Cor ${c}`}
                  onClick={() => set("cor_destaque", c)}
                  className={`h-9 w-9 rounded-full border-2 ${
                    form.cor_destaque === c ? "border-foreground" : "border-transparent"
                  }`}
                  style={{ background: c }}
                />
              ))}
            </div>
          </div>
          <div className="space-y-3 border-t border-border pt-5">
            <div>
              <Label>Redes sociais</Label>
              <p className="text-xs text-muted-foreground">Só aparecem na página pública os campos preenchidos.</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {REDES.map(({ chave, nome, dica }) => (
                <Campo key={chave} label={nome}>
                  <Input
                    placeholder={dica}
                    value={redes[chave] ?? ""}
                    aria-invalid={!!errosRedes[chave]}
                    onChange={(e) => setRedes((r) => ({ ...r, [chave]: e.target.value }))}
                  />
                  {errosRedes[chave] && <p className="mt-1 text-xs text-destructive">{errosRedes[chave]}</p>}
                </Campo>
              ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-[1fr_2fr]">
              <Campo label="Outro (nome)">
                <Input
                  maxLength={40}
                  placeholder="Ex.: Cardápio"
                  value={redes.outro?.nome ?? ""}
                  onChange={(e) => setRedes((r) => ({ ...r, outro: { nome: e.target.value, url: r.outro?.url ?? "" } }))}
                />
              </Campo>
              <Campo label="Outro (link)">
                <Input
                  placeholder="https://..."
                  value={redes.outro?.url ?? ""}
                  onChange={(e) => setRedes((r) => ({ ...r, outro: { nome: r.outro?.nome ?? "", url: e.target.value } }))}
                />
              </Campo>
            </div>
            {errosRedes["outro"] && <p className="text-xs text-destructive">{errosRedes["outro"]}</p>}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-soft)]">
          <p className="mb-3 px-2 text-sm text-muted-foreground">Pré-visualização ao vivo</p>
          <div className="overflow-hidden rounded-2xl border border-border">
            {form.banner ? (
              <img
                src={form.banner}
                alt="Banner do estabelecimento"
                loading="lazy"
                className="h-24 w-full object-cover"
              />
            ) : (
              <div className="h-24 w-full bg-muted" />
            )}
            <div className="relative z-10 -mt-8 px-5 pb-5">
              <LogoBarbearia logo={form.logo} nome={form.nome} className="h-14 w-14 rounded-2xl text-lg ring-4 ring-card" />
              <h3 className="mt-3 font-display text-xl font-bold">{form.nome}</h3>
              <p className="text-sm text-muted-foreground">{form.endereco}</p>
              <IconesRedes redes={redesOk} className="mt-3" />
              <LocalizacaoBarbearia barbearia={form} />
              <div className="mt-4 flex gap-3">
                {barbeiros.slice(0, 3).map((b) => (
                  <div key={b.id} className="min-w-0 flex-1 rounded-xl border border-border p-2 text-center">
                    {b.foto ? (
                      <img
                        src={b.foto}
                        alt={b.nome}
                        loading="lazy"
                        width={48}
                        height={48}
                        className="mx-auto h-12 w-12 rounded-full object-cover"
                      />
                    ) : (
                      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-muted text-sm font-semibold">
                        {b.nome.slice(0, 1)}
                      </span>
                    )}
                    <p className="mt-1.5 truncate text-xs font-medium">{b.nome}</p>
                    <p className="flex items-center justify-center gap-0.5 text-[11px] text-muted-foreground">
                      <Star className="h-3 w-3 fill-brand text-brand" /> {b.avaliacao}
                    </p>
                  </div>
                ))}
              </div>
              <Button className="mt-4 w-full rounded-full bg-brand text-brand-foreground hover:bg-brand/90">
                Agendar horário
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
