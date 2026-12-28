import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Bot, CalendarClock, Check, CircleAlert, Copy, CreditCard, ExternalLink, Eye, Gift, Globe, MapPin, Palette, Percent, Share2, ShoppingBag, Store, Wallet, MessagesSquare } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { GaleriaForm } from "@/components/painel/personalizacao/galeria-form";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { supabase } from "@/integrations/supabase/client";
import { PreviaPagina } from "@/components/painel/personalizacao/previa";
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
import { REDES, normalizarRedes, type RedesSociais } from "@/lib/redes";
import { resolverLocalizacao } from "@/lib/localizacao.functions";

export const Route = createFileRoute("/painel/personalizacao")({
  head: () => ({
    meta: [
      { title: "Personalização — Marrqá" },
      {
        name: "description",
        content:
          "Ajuste logo, banner e cor de destaque e veja o resultado ao vivo na página pública.",
      },
      { property: "og:title", content: "Personalização — Marrqá" },
      { property: "og:description", content: "Logo, banner e cor de destaque do estabelecimento." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Personalizacao,
});

const cores: [nome: string, cor: string][] = [
  ["Preto", "#18181b"], ["Grafite", "#475569"], ["Marrom", "#7c4a2d"], ["Dourado", "#c9982f"],
  ["Laranja", "oklch(0.74 0.17 55)"], ["Vermelho", "oklch(0.62 0.2 20)"], ["Vinho", "#8b1e3f"], ["Rosa", "#db5c8f"],
  ["Roxo", "oklch(0.55 0.13 300)"], ["Azul", "oklch(0.66 0.15 250)"], ["Marinho", "#1e3a8a"], ["Verde", "oklch(0.68 0.14 155)"],
];

const DESC_MODULO: Record<string, { d: string; i: typeof Store }> = {
  produtos: { d: "Venda produtos na sua página", i: ShoppingBag },
  atendente: { d: "IA que agenda pelo WhatsApp", i: Bot },
  conversas: { d: "Caixa de mensagens do WhatsApp", i: MessagesSquare },
  clube: { d: "Cartão presente, pacotes e assinaturas", i: Gift },
  financeiro: { d: "Receitas, despesas e relatórios", i: Wallet },
  comissoes: { d: "Comissão de cada profissional", i: Percent },
};
const PREFIXO: Partial<Record<string, string>> = { instagram: "instagram.com/", facebook: "facebook.com/", tiktok: "tiktok.com/", youtube: "youtube.com/" };

function hexClaro(c: string) {
  const m = /^#([0-9a-f]{6})$/i.exec(c);
  if (!m) return false;
  const n = parseInt(m[1]!, 16), [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b! > 0.6;
}
const limparSlug = (v: string) => v.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
type Aba = "visual" | "dados" | "negocio" | "agenda" | "redes";

function Personalizacao() {
  const { barbearia, barbeiros, servicos, salvarBarbearia } = useTenant();
  const localizar = useServerFn(resolverLocalizacao);
  const [salvando, setSalvando] = useState(false);
  const [localizacaoErro, setLocalizacaoErro] = useState("");
  const [aba, setAba] = useState<Aba>("visual");
  const [previaAberta, setPreviaAberta] = useState(false);
  const montar = () => {
    const ini = (barbearia.redes_sociais ?? {}) as RedesSociais;
    return {
      form: {
        nome: barbearia.nome, slug: barbearia.slug, logo: barbearia.logo, banner: barbearia.banner, endereco: barbearia.endereco,
        google_place_id: barbearia.google_place_id ?? "", localizacao_endereco: barbearia.localizacao_endereco ?? "",
        whatsapp: barbearia.whatsapp, cor_destaque: barbearia.cor_destaque, fuso: barbearia.fuso ?? FUSO_PADRAO,
        segmento: barbearia.segmento ?? "barbearia", segmento_outro: barbearia.segmento_outro ?? "", descricao: barbearia.descricao ?? "",
      },
      redes: { ...ini, outro: ini.outro ?? { nome: "", url: "" } } as RedesSociais,
      modulos: modulosAtivos(barbearia.segmento, barbearia.modulos) as string[],
      maxAbertos: barbearia.max_agendamentos_abertos ?? 2,
      galeria: barbearia.galeria ?? [],
    };
  };
  const [base, setBase] = useState(montar);
  const [form, setForm] = useState(base.form);
  const [redes, setRedes] = useState<RedesSociais>(base.redes);
  const [modulos, setModulos] = useState<string[]>(base.modulos);
  const [maxAbertos, setMaxAbertos] = useState(base.maxAbertos);
  const [galeria, setGaleria] = useState<string[]>(base.galeria);
  const { redes: redesOk, erros: errosRedes } = normalizarRedes(redes);
  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const alterado = useMemo(() => JSON.stringify({ form, redes, modulos: [...modulos].sort(), maxAbertos, galeria }) !== JSON.stringify({ ...base, modulos: [...base.modulos].sort() }), [form, redes, modulos, maxAbertos, galeria, base]);
  useEffect(() => {
    if (!alterado) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", h); return () => window.removeEventListener("beforeunload", h);
  }, [alterado]);

  const slugLimpo = limparSlug(form.slug);
  const [slugLivre, setSlugLivre] = useState<boolean | null>(null);
  useEffect(() => {
    if (!slugLimpo || slugLimpo === barbearia.slug) { setSlugLivre(null); return; }
    const t = setTimeout(async () => { const { data } = await supabase.rpc("slug_disponivel", { _slug: slugLimpo }); setSlugLivre(data === true); }, 450);
    return () => clearTimeout(t);
  }, [slugLimpo, barbearia.slug]);

  const descartar = () => { setForm(base.form); setRedes(base.redes); setModulos(base.modulos); setMaxAbertos(base.maxAbertos); setGaleria(base.galeria); setLocalizacaoErro(""); };
  const salvar = async () => {
    try {
      if (Object.keys(errosRedes).length) { setAba("redes"); toast.error("Corrija os links das redes sociais antes de salvar."); return; }
      if (slugLivre === false) { setAba("dados"); toast.error("Esse link já está em uso."); return; }
      setSalvando(true); setLocalizacaoErro("");
      let local = { google_place_id: form.google_place_id || null, localizacao_endereco: form.localizacao_endereco || null };
      if (form.endereco.trim() && (form.endereco.trim() !== form.localizacao_endereco || !form.google_place_id)) {
        try { const r = await localizar({ data: { endereco: form.endereco.trim() } }); local = { google_place_id: r.placeId, localizacao_endereco: r.endereco }; }
        catch (e) { setLocalizacaoErro(e instanceof Error ? e.message : "Não foi possível confirmar o endereço no mapa."); local = { google_place_id: null, localizacao_endereco: null }; }
      } else if (!form.endereco.trim()) local = { google_place_id: null, localizacao_endereco: null };
      await salvarBarbearia({
        ...form, ...local, endereco: form.endereco.trim(), redes_sociais: redesOk, modulos, galeria, descricao: form.descricao.trim(),
        segmento_outro: form.segmento === "outros" && form.segmento_outro.trim() ? form.segmento_outro.trim() : null,
        max_agendamentos_abertos: Math.min(20, Math.max(1, maxAbertos)), slug: slugLimpo,
      });
      const novoForm = { ...form, slug: slugLimpo, endereco: form.endereco.trim(), google_place_id: local.google_place_id ?? "", localizacao_endereco: local.localizacao_endereco ?? "" };
      setForm(novoForm); setBase({ form: novoForm, redes, modulos, maxAbertos, galeria }); setSlugLivre(null);
      toast.success("Personalização salva");
    } catch (e) {
      const m = e instanceof Error ? e.message : "";
      toast.error(m.includes("duplicate") ? "Esse link já está em uso." : m || "Não foi possível salvar");
    } finally { setSalvando(false); }
  };

  const temRede = Object.entries(redesOk).some(([k, v]) => k !== "outro" && !!v);
  const checklist: { ok: boolean; t: string; aba: Aba }[] = [
    { ok: /^https?:/.test(form.logo), t: "Enviar a logo", aba: "visual" },
    { ok: !!form.banner, t: "Enviar a capa", aba: "visual" },
    { ok: !!form.endereco.trim(), t: "Preencher o endereço", aba: "dados" },
    { ok: !!form.whatsapp.trim(), t: "Preencher o WhatsApp", aba: "dados" },
    { ok: temRede, t: "Adicionar uma rede social", aba: "redes" },
  ];
  const pct = Math.round((checklist.filter((c) => c.ok).length / checklist.length) * 100);
  const link = typeof window !== "undefined" ? `${window.location.origin}/b/${slugLimpo || barbearia.slug}` : "";

  const abas: [Aba, string, typeof Store][] = [["visual", "Visual", Palette], ["dados", "Dados e contato", MapPin], ["redes", "Redes sociais", Share2], ["negocio", "Negócio e menu", Store], ["agenda", "Agenda", CalendarClock]];
  const previa = <PreviaPagina form={form} redesOk={redesOk} barbeiros={barbeiros} servicos={servicos} />;

  return (
    <div style={{ ["--brand" as string]: form.cor_destaque }} className="pb-24">
      <PageHeader
        titulo="Personalização"
        sub="É assim que o cliente vê a sua página de agendamento."
        acao={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="lg:hidden" onClick={() => setPreviaAberta(true)}><Eye className="mr-1.5 h-4 w-4" /> Ver prévia</Button>
            <Button variant="outline" asChild>
              <Link to="/b/$slug" params={{ slug: barbearia.slug }}><ExternalLink className="mr-1.5 h-4 w-4" /> Página pública</Link>
            </Button>
          </div>
        }
      />

      {pct < 100 && (
        <div className="mb-5 rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-soft)]">
          <div className="flex items-center gap-4">
            <p className="shrink-0 text-sm font-medium">Página {pct}% pronta</p>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-brand transition-all" style={{ width: `${pct}%` }} /></div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {checklist.filter((c) => !c.ok).map((c) => (
              <button key={c.t} type="button" onClick={() => setAba(c.aba)} className="min-h-9 rounded-full bg-muted px-3.5 text-xs font-medium hover:bg-accent">{c.t}</button>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Tabs value={aba} onValueChange={(v) => setAba(v as Aba)} className="min-w-0">
          <TabsList className="-mx-4 mb-4 flex h-auto w-auto justify-start gap-2 overflow-x-auto rounded-none bg-transparent px-4 py-0 [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0">
            {abas.map(([k, t, I]) => (
              <TabsTrigger key={k} value={k} className="min-h-10 shrink-0 gap-2 border border-border bg-card px-4 data-[state=active]:border-foreground data-[state=active]:bg-foreground data-[state=active]:text-background">
                <I className="h-4 w-4" /> {t}
                {k === "redes" && Object.keys(errosRedes).length > 0 && <span className="h-2 w-2 rounded-full bg-destructive" />}
              </TabsTrigger>
            ))}
          </TabsList>
          <div className="rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-soft)] sm:p-6">
            <TabsContent value="visual" className="mt-0 space-y-6">
              <div className="space-y-1.5">
                <UploadFoto pasta="banners" label="Capa" formato="larga" valor={form.banner} onChange={(url) => set("banner", url)} />
                <p className="text-xs text-muted-foreground">Uma foto larga do seu espaço (1600×600). As bordas podem ser cortadas no celular.</p>
              </div>
              <div className="space-y-1.5">
                <UploadFoto pasta="logos" label="Logo" valor={/^https?:/.test(form.logo) ? form.logo : ""} onChange={(url) => set("logo", url)} />
                {/^https?:/.test(form.logo) ? (
                  <button type="button" className="text-xs text-muted-foreground underline underline-offset-4" onClick={() => set("logo", form.nome.slice(0, 2).toUpperCase())}>Usar iniciais no lugar da imagem</button>
                ) : (
                  <label className="flex items-center gap-3 text-xs text-muted-foreground">Sem logo, mostramos as iniciais: <Input aria-label="Iniciais da logo" className="w-20 text-center font-semibold" maxLength={3} value={form.logo} onChange={(e) => set("logo", e.target.value.toUpperCase())} /></label>
                )}
              </div>
              <GaleriaForm fotos={galeria} onChange={setGaleria} />
              <div className="space-y-3">
                <Label>Cor da página</Label>
                <div className="grid grid-cols-4 gap-x-2 gap-y-3 sm:grid-cols-6">
                  {cores.map(([nome, c]) => {
                    const on = form.cor_destaque === c;
                    return (
                      <button key={c} type="button" aria-pressed={on} onClick={() => set("cor_destaque", c)} style={{ ["--brand" as string]: c }} className="flex flex-col items-center gap-1.5 rounded-lg text-xs text-muted-foreground aria-pressed:font-semibold aria-pressed:text-foreground">
                        <span className={`grid h-11 w-11 place-items-center rounded-full bg-brand text-brand-foreground ring-offset-2 ring-offset-card transition ${on ? "ring-2 ring-foreground" : ""}`}>{on && <Check className="h-5 w-5" />}</span>
                        {nome}
                      </button>
                    );
                  })}
                </div>
                <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-full border border-input px-4 text-sm font-medium hover:bg-accent sm:w-fit">
                  <input type="color" aria-label="Escolher outra cor" className="h-7 w-7 cursor-pointer rounded-full border-0 bg-transparent p-0" value={/^#[0-9a-f]{6}$/i.test(form.cor_destaque) ? form.cor_destaque : "#7c5cbf"} onChange={(e) => set("cor_destaque", e.target.value)} />
                  Usar a cor da minha marca
                </label>
                {hexClaro(form.cor_destaque) && <p role="alert" className="flex items-center gap-1.5 text-xs text-destructive"><CircleAlert className="h-3.5 w-3.5 shrink-0" /> Cor muito clara: ícones e detalhes podem ficar apagados no fundo branco.</p>}
              </div>
              {barbeiros.some((b) => !b.foto) && <p className="rounded-xl bg-muted p-3 text-xs text-muted-foreground">Sem foto: {barbeiros.filter((b) => !b.foto).map((b) => b.nome).join(", ")}. <Link to="/painel/equipe" className="font-medium text-foreground underline underline-offset-4">Adicionar na Equipe</Link></p>}
            </TabsContent>

            <TabsContent value="dados" className="mt-0 space-y-5">
              <Campo label="Nome exibido"><Input value={form.nome} maxLength={80} onChange={(e) => set("nome", e.target.value)} /></Campo>
              <Campo label="Sobre o estabelecimento">
                <Textarea aria-label="Sobre o estabelecimento" rows={4} maxLength={1500} placeholder="Conte o que o cliente encontra aqui." value={form.descricao} onChange={(e) => set("descricao", e.target.value)} />
              </Campo>
              <Campo label="Link público">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="hidden shrink-0 text-sm text-muted-foreground sm:inline">/b/</span>
                  <Input value={form.slug} onChange={(e) => set("slug", e.target.value)} aria-invalid={slugLivre === false} />
                  <Button type="button" variant="outline" size="icon" className="shrink-0 rounded-full" aria-label="Copiar link" onClick={async () => { await navigator.clipboard.writeText(link).catch(() => {}); toast.success("Link copiado"); }}><Copy className="h-4 w-4" /></Button>
                </div>
                <p className={`mt-1 text-xs ${slugLivre === false ? "text-destructive" : "text-muted-foreground"}`}>
                  {slugLivre === false ? "Esse link já está em uso. Escolha outro." : slugLivre ? <span className="inline-flex items-center gap-1"><Check className="h-3 w-3" /> Disponível: {link}</span> : link}
                </p>
              </Campo>
              <Campo label="Endereço">
                <Input aria-label="Endereço do estabelecimento" maxLength={300} placeholder="Rua, número, bairro, cidade e CEP" value={form.endereco} onChange={(e) => setForm((f) => ({ ...f, endereco: e.target.value, google_place_id: "", localizacao_endereco: "" }))} />
                <p className="mt-1 text-xs text-muted-foreground">{form.google_place_id ? <span className="inline-flex items-center gap-1"><Check className="h-3 w-3" /> Confirmado no mapa</span> : "Ao salvar, confirmamos o endereço no mapa para os botões Como chegar e Waze."}</p>
              </Campo>
              {localizacaoErro && <p role="alert" className="text-sm text-destructive">Endereço salvo, mas o mapa não foi confirmado: {localizacaoErro}</p>}
              <Campo label="WhatsApp do estabelecimento">
                <Input inputMode="tel" value={form.whatsapp} onChange={(e) => set("whatsapp", e.target.value)} placeholder="(85) 99999-0000" />
                <p className="mt-1 text-xs text-muted-foreground">Usado no botão "Falar com" da página e nas vendas pelo WhatsApp.</p>
              </Campo>
            </TabsContent>

            <TabsContent value="negocio" className="mt-0 space-y-5">
              <Campo label="Tipo de negócio">
                <SeletorSegmento valor={form.segmento} outro={form.segmento_outro} onChange={(v) => set("segmento", v)} onOutro={(v) => set("segmento_outro", v)} />
              </Campo>
              <div>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <Label>Partes do menu</Label>
                  <button type="button" className="text-xs text-muted-foreground underline" onClick={() => setModulos(modulosPadrao(form.segmento))}>Usar o padrão do tipo de negócio</button>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {MODULOS.map((m) => {
                    const on = modulos.includes(m.id); const info = DESC_MODULO[m.id]; const I = info?.i ?? CreditCard;
                    return (
                      <button key={m.id} type="button" role="switch" aria-checked={on} onClick={() => setModulos((l) => (on ? l.filter((x) => x !== m.id) : [...l, m.id]))}
                        className={`flex items-center gap-3 rounded-xl border p-3 text-left transition-colors border-border hover:bg-muted`}>
                        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${on ? "bg-brand text-brand-foreground" : "bg-muted text-muted-foreground"}`}><I className="h-4 w-4" /></span>
                        <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{m.rotulo}</span><span className="block truncate text-xs text-muted-foreground">{info?.d}</span></span>
                        <span aria-hidden className={`flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors ${on ? "bg-foreground" : "bg-input"}`}><span className={`h-5 w-5 rounded-full bg-card shadow transition-transform ${on ? "translate-x-5" : ""}`} /></span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </TabsContent>

            <TabsContent value="agenda" className="mt-0 grid gap-5 sm:grid-cols-2">
              <Campo label="Fuso horário">
                <select className="h-11 w-full rounded-lg border border-input bg-card px-3.5 text-sm" value={form.fuso} onChange={(e) => set("fuso", e.target.value)}>
                  {FUSOS_BR.map((f) => <option key={f} value={f}>{f.replace("America/", "").replace("_", " ")}</option>)}
                </select>
                <p className="mt-1 text-xs text-muted-foreground">Os horários da agenda e dos lembretes seguem a hora da sua cidade, mesmo para quem acessa de outro lugar.</p>
              </Campo>
              <Campo label="Agendamentos em aberto por cliente">
                <Input type="number" min={1} max={20} value={maxAbertos} onChange={(e) => setMaxAbertos(Number(e.target.value) || 1)} />
                <p className="mt-1 text-xs text-muted-foreground">Quantos horários futuros o mesmo WhatsApp pode ter ao mesmo tempo (1 a 20). Evita reservas falsas.</p>
              </Campo>
            </TabsContent>

            <TabsContent value="redes" className="mt-0 space-y-4">
              <p className="text-xs text-muted-foreground">Só aparecem na página pública os campos preenchidos.</p>
              <div className="grid gap-4 sm:grid-cols-2">
                {REDES.map(({ chave, nome, dica }) => {
                  const v = redes[chave] ?? ""; const erro = errosRedes[chave];
                  return (
                    <Campo key={chave} label={nome}>
                      <div className="relative">
                        {PREFIXO[chave] && !/^(https?:|@)/.test(v) && v && <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">{PREFIXO[chave]}</span>}
                        <Input placeholder={dica} value={v} aria-invalid={!!erro} className="pr-9" style={PREFIXO[chave] && !/^(https?:|@)/.test(v) && v ? { paddingLeft: `${(PREFIXO[chave]!.length * 0.42 + 1).toFixed(1)}rem` } : undefined}
                          onChange={(e) => setRedes((r) => ({ ...r, [chave]: e.target.value }))} />
                        {v && <span className="absolute right-3 top-1/2 -translate-y-1/2">{erro ? <CircleAlert className="h-4 w-4 text-destructive" /> : <Check className="h-4 w-4 text-brand" />}</span>}
                      </div>
                      {erro && <p className="mt-1 text-xs text-destructive">{erro}</p>}
                    </Campo>
                  );
                })}
              </div>
              <div className="grid gap-3 sm:grid-cols-[1fr_2fr]">
                <Campo label="Outro (nome)"><Input maxLength={40} placeholder="Ex.: Cardápio" value={redes.outro?.nome ?? ""} onChange={(e) => setRedes((r) => ({ ...r, outro: { nome: e.target.value, url: r.outro?.url ?? "" } }))} /></Campo>
                <Campo label="Outro (link)"><Input placeholder="https://..." value={redes.outro?.url ?? ""} onChange={(e) => setRedes((r) => ({ ...r, outro: { nome: r.outro?.nome ?? "", url: e.target.value } }))} /></Campo>
              </div>
              {errosRedes["outro"] && <p className="text-xs text-destructive">{errosRedes["outro"]}</p>}
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Globe className="h-3.5 w-3.5" /> Dica: cole o link completo ou só o @ do perfil.</p>
            </TabsContent>
          </div>
        </Tabs>

        <aside className="hidden lg:block">
          <div className="sticky top-4 max-h-[calc(100vh-2rem)] overflow-y-auto">
            <p className="mb-3 text-center text-sm text-muted-foreground">Prévia ao vivo</p>
            {previa}
          </div>
        </aside>
      </div>

      <Sheet open={previaAberta} onOpenChange={setPreviaAberta}>
        <SheetContent side="bottom" className="max-h-[92vh] overflow-y-auto rounded-t-3xl">
          <SheetHeader><SheetTitle>Prévia da sua página</SheetTitle></SheetHeader>
          <div className="mt-3">{previa}</div>
        </SheetContent>
      </Sheet>

      {alterado && (
        <div className="fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 px-3 md:bottom-4 lg:left-64">
          <div className="mx-auto flex max-w-3xl items-center gap-2 rounded-full bg-foreground p-1.5 pl-5 text-background shadow-[var(--shadow-lift)]">
            <p className="min-w-0 flex-1 truncate text-sm font-medium">Não salvo</p>
            <Button variant="ghost" className="px-3 hover:bg-background/15 hover:text-background" onClick={descartar} disabled={salvando}>Descartar</Button>
            <Button className="bg-background text-foreground hover:bg-background/90" onClick={salvar} disabled={salvando}>{salvando ? "Salvando..." : "Salvar"}</Button>
          </div>
        </div>
      )}
    </div>
  );
}
