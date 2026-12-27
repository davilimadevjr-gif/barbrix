import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SeletorSegmento } from "@/components/seletor-segmento";
import { supabase } from "@/integrations/supabase/client";
import { conta, erroAdm, lerUsuarios, rpcAdm } from "@/lib/adm";
import { excluirCliente } from "@/lib/admin.functions";

const slugDe = (v: string) => v.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
interface Dados { nome: string; slug: string; whatsapp: string; endereco: string; segmento: string; segmento_outro: string | null }
const VAZIO: Dados = { nome: "", slug: "", whatsapp: "", endereco: "", segmento: "barbearia", segmento_outro: null };

/** id null cria um estabelecimento; com id, edita. */
export function ClienteDialogo({ id, aoFechar }: { id: string | null; aoFechar: () => void }) {
  const { data, isError } = useQuery({
    queryKey: ["admin-cliente", id],
    enabled: !!id,
    gcTime: 0,
    queryFn: async () => {
      const { data, error } = await supabase.from("barbearias").select("nome, slug, whatsapp, endereco, segmento, segmento_outro").eq("id", id!).single();
      if (error) throw error;
      return data as Dados;
    },
  });
  const inicial = id ? data : VAZIO;
  return (
    <Dialog open onOpenChange={(v) => { if (!v) aoFechar(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{id ? "Editar cliente" : "Novo cliente"}</DialogTitle>
          <DialogDescription>{id ? "Dados do estabelecimento." : "Cria o estabelecimento com grade de segunda a sábado, das 9h às 19h."}</DialogDescription>
        </DialogHeader>
        {inicial ? <Formulario id={id} inicial={inicial} aoFechar={aoFechar} />
          : <p role="status" className="text-sm text-muted-foreground">{isError ? "Não foi possível carregar." : "Carregando…"}</p>}
      </DialogContent>
    </Dialog>
  );
}

function Formulario({ id, inicial, aoFechar }: { id: string | null; inicial: Dados; aoFechar: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState(inicial);
  const [dono, setDono] = useState({ email: "", nome: "", senha: "" });
  const [confirmaSlug, setConfirmaSlug] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const { data: usuarios } = useQuery({ queryKey: ["admin-usuarios"], queryFn: lerUsuarios, enabled: !id });
  const email = dono.email.trim().toLowerCase();
  const existente = usuarios?.find((u) => u.email?.toLowerCase() === email);

  const pronto = async (msg: string) => {
    toast.success(msg);
    await Promise.all([qc.invalidateQueries({ queryKey: ["admin-painel"] }), qc.invalidateQueries({ queryKey: ["admin-usuarios"] })]);
    aoFechar();
  };
  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    setOcupado(true);
    try {
      let owner = existente?.id ?? null;
      if (!id && !owner) {
        owner = await conta({ acao: "criar", email, nome: dono.nome, senha: dono.senha }, "Usuário criado.");
        if (!owner) return;
        await qc.invalidateQueries({ queryKey: ["admin-usuarios"] }); // se o próximo passo falhar, o dono já aparece como existente
      }
      const { error } = await rpcAdm("admin_salvar_barbearia", {
        _id: id, _owner_id: owner, _nome: f.nome, _slug: f.slug, _whatsapp: f.whatsapp, _endereco: f.endereco, _segmento: f.segmento, _segmento_outro: f.segmento_outro,
      });
      if (error) { toast.error(erroAdm(error)); return; }
      await pronto(id ? "Cliente atualizado." : "Cliente criado.");
    } finally { setOcupado(false); }
  };
  const excluir = async () => {
    if (!id) return;
    setOcupado(true);
    const r = await excluirCliente({ data: { barbearia_id: id, slug: confirmaSlug } }).catch(() => ({ ok: false as const, erro: "Não foi possível excluir." }));
    setOcupado(false);
    if (!r.ok) toast.error(r.erro); else await pronto("Cliente excluído.");
  };

  return (
    <>
      <form onSubmit={salvar} className="space-y-4">
        <div><Label htmlFor="c-nome">Nome</Label><Input id="c-nome" required minLength={2} maxLength={120} value={f.nome}
          onChange={(e) => setF({ ...f, nome: e.target.value, ...(id ? {} : { slug: slugDe(e.target.value) }) })} /></div>
        <div><Label htmlFor="c-slug">Endereço do link (/b/…)</Label><Input id="c-slug" required maxLength={60} pattern="[a-z0-9]+(-[a-z0-9]+)*" title="Letras minúsculas, números e hífen" value={f.slug} onChange={(e) => setF({ ...f, slug: e.target.value })} />
          {id && f.slug !== inicial.slug && <p className="mt-1 text-xs text-destructive">O link antigo para de funcionar.</p>}</div>
        <div><Label>Segmento</Label><SeletorSegmento valor={f.segmento} outro={f.segmento_outro ?? ""} onChange={(s) => setF({ ...f, segmento: s })} onOutro={(t) => setF({ ...f, segmento_outro: t })} /></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><Label htmlFor="c-wa">WhatsApp</Label><Input id="c-wa" type="tel" value={f.whatsapp} onChange={(e) => setF({ ...f, whatsapp: e.target.value })} /></div>
          <div><Label htmlFor="c-end">Endereço</Label><Input id="c-end" value={f.endereco} onChange={(e) => setF({ ...f, endereco: e.target.value })} /></div>
        </div>
        {!id && (
          <fieldset className="space-y-3 rounded-xl border border-border p-3">
            <legend className="px-1 text-sm font-medium">Dono</legend>
            <div><Label htmlFor="d-email">E-mail</Label><Input id="d-email" type="email" required autoComplete="off" value={dono.email} onChange={(e) => setDono({ ...dono, email: e.target.value })} /></div>
            {existente ? <p className="text-xs text-muted-foreground">Usuário já cadastrado: entra com o acesso que já tem.</p> : <>
              <div><Label htmlFor="d-nome">Nome</Label><Input id="d-nome" value={dono.nome} onChange={(e) => setDono({ ...dono, nome: e.target.value })} /></div>
              <div><Label htmlFor="d-senha">Senha inicial</Label><Input id="d-senha" type="password" required minLength={8} maxLength={72} autoComplete="new-password" value={dono.senha} onChange={(e) => setDono({ ...dono, senha: e.target.value })} />
                <p className="mt-1 text-xs text-muted-foreground">Envie ao dono por um canal seguro.</p></div>
            </>}
          </fieldset>
        )}
        <Button type="submit" disabled={ocupado || (!id && !usuarios)} className="w-full">{id ? "Salvar" : "Criar cliente"}</Button>
      </form>
      {id && (
        <details className="rounded-xl border border-destructive/40 p-3 text-sm">
          <summary className="cursor-pointer font-medium text-destructive">Excluir cliente</summary>
          <p className="mt-2 text-muted-foreground">Apaga agenda, clientes, financeiro e conversas. Não dá para desfazer. Para só suspender, use Bloqueado.</p>
          <Label htmlFor="x-slug" className="mt-3 block">Digite <b>{inicial.slug}</b> para confirmar</Label>
          <div className="mt-1 flex gap-2"><Input id="x-slug" autoComplete="off" value={confirmaSlug} onChange={(e) => setConfirmaSlug(e.target.value)} />
            <Button type="button" variant="destructive" disabled={ocupado || confirmaSlug !== inicial.slug} onClick={excluir}>Excluir</Button></div>
        </details>
      )}
    </>
  );
}
