import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { conta, erroAdm, lerUsuarios, rpcAdm, type Usuario } from "@/lib/adm";

export function Usuarios({ meuId }: { meuId: string }) {
  const qc = useQueryClient();
  const [busca, setBusca] = useState("");
  const [senhaDe, setSenhaDe] = useState<Usuario | "novo" | null>(null);
  const { data, isError } = useQuery({ queryKey: ["admin-usuarios"], queryFn: lerUsuarios });
  const recarregar = () => qc.invalidateQueries({ queryKey: ["admin-usuarios"] });
  const agir = async (pergunta: string | null, dados: Parameters<typeof conta>[0]) => {
    if (pergunta && !confirm(pergunta)) return;
    if ((await conta(dados)) !== null) await recarregar();
  };
  const papel = async (u: Usuario) => {
    if (!confirm(u.adm ? `Tirar o acesso de adm de ${u.email}?` : `Tornar ${u.email} adm? Essa pessoa vai ver e alterar todos os clientes.`)) return;
    const { error } = await rpcAdm("admin_papel", { _user_id: u.id, _adm: !u.adm });
    if (error) toast.error(erroAdm(error)); else toast.success("Salvo.");
    await recarregar();
  };
  const t = busca.trim().toLowerCase();
  const lista = (data ?? []).filter((u) => !t || `${u.email} ${u.nome} ${u.estabelecimentos.join(" ")}`.toLowerCase().includes(t));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <Input aria-label="Buscar usuário" placeholder="Buscar por nome, e-mail ou estabelecimento" className="max-w-sm" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <Button onClick={() => setSenhaDe("novo")}>Novo usuário</Button>
      </div>
      {isError ? <p role="alert" className="text-sm text-destructive">Não foi possível carregar os usuários.</p> : !data ? <p role="status" className="text-sm text-muted-foreground">Carregando usuários…</p> : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full min-w-[52rem] text-left text-sm">
            <thead className="border-b border-border text-xs text-muted-foreground"><tr>
              {["Usuário", "Estabelecimento", "Situação", "Último acesso", "Ações"].map((x) => <th key={x} className="px-4 py-3 font-medium">{x}</th>)}
            </tr></thead>
            <tbody className="divide-y divide-border">
              {lista.map((u) => (
                <tr key={u.id} className="align-top">
                  <td className="px-4 py-3"><p className="font-medium">{u.nome || u.email}</p>{u.nome && <p className="text-xs text-muted-foreground">{u.email}</p>}</td>
                  <td className="px-4 py-3">{u.estabelecimentos.join(", ") || "—"}</td>
                  <td className="px-4 py-3">{u.bloqueado ? <span className="text-destructive">Bloqueado</span> : u.confirmado ? "Ativo" : "E-mail não confirmado"}
                    <p className="text-xs text-muted-foreground">{[u.adm && "Adm", u.google && "Google"].filter(Boolean).join(" · ")}</p></td>
                  <td className="px-4 py-3">{u.ultimo_acesso ? new Date(u.ultimo_acesso).toLocaleDateString("pt-BR") : "Nunca"}</td>
                  <td className="px-4 py-3"><div className="flex flex-wrap gap-2">
                    {u.id === meuId ? <span className="text-xs text-muted-foreground">Você</span> : <>
                      {!u.adm && <>
                        {!u.confirmado && <Button size="sm" variant="outline" onClick={() => agir(null, { acao: "confirmar", id: u.id })}>Confirmar e-mail</Button>}
                        <Button size="sm" variant="outline" onClick={() => setSenhaDe(u)}>Definir senha</Button>
                        <Button size="sm" variant="outline" onClick={() => agir(u.bloqueado ? null : `Bloquear ${u.email}? A pessoa não consegue mais entrar.`, { acao: "bloquear", id: u.id, bloqueado: !u.bloqueado })}>{u.bloqueado ? "Desbloquear" : "Bloquear"}</Button>
                      </>}
                      <Button size="sm" variant="outline" onClick={() => papel(u)}>{u.adm ? "Tirar adm" : "Tornar adm"}</Button>
                      {!u.adm && u.estabelecimentos.length === 0 && <Button size="sm" variant="ghost" className="text-destructive" onClick={() => agir(`Excluir ${u.email}? Não dá para desfazer.`, { acao: "excluir", id: u.id })}>Excluir</Button>}
                    </>}
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
          {lista.length === 0 && <p className="p-4 text-sm text-muted-foreground">Nenhum usuário encontrado.</p>}
        </div>
      )}
      {senhaDe && <SenhaDialogo alvo={senhaDe} aoFechar={(ok) => { setSenhaDe(null); if (ok) void recarregar(); }} />}
    </div>
  );
}

function SenhaDialogo({ alvo, aoFechar }: { alvo: Usuario | "novo"; aoFechar: (ok: boolean) => void }) {
  const [ocupado, setOcupado] = useState(false);
  const novo = alvo === "novo";
  const salvar = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget), v = (k: string) => String(f.get(k) ?? "");
    setOcupado(true);
    const r = await conta(novo ? { acao: "criar", email: v("email"), nome: v("nome"), senha: v("senha") } : { acao: "senha", id: alvo.id, senha: v("senha") }, novo ? "Usuário criado." : "Senha trocada.");
    setOcupado(false);
    if (r !== null) aoFechar(true);
  };
  return (
    <Dialog open onOpenChange={(o) => { if (!o) aoFechar(false); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>{novo ? "Novo usuário" : "Definir senha"}</DialogTitle>
          <DialogDescription>{novo ? "O usuário já pode entrar com esta senha." : alvo.email}</DialogDescription></DialogHeader>
        <form onSubmit={salvar} className="space-y-4">
          {novo && <>
            <div><Label htmlFor="u-nome">Nome</Label><Input id="u-nome" name="nome" maxLength={120} /></div>
            <div><Label htmlFor="u-email">E-mail</Label><Input id="u-email" name="email" type="email" required autoComplete="off" /></div>
          </>}
          <div><Label htmlFor="u-senha">Senha</Label><Input id="u-senha" name="senha" type="password" required minLength={8} maxLength={72} autoComplete="new-password" /></div>
          <Button type="submit" disabled={ocupado} className="w-full">Salvar</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
