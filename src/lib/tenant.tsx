import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  type ReactNode,
} from "react";
import type { ItemPedido } from "@/lib/itens";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { termos } from "./segmentos";
import type {
  Agendamento,
  Barbearia,
  Barbeiro,
  BarbeiroHorario,
  BarbeiroServico,
  Bloqueio,
  Folga,
  RespostaAgenda,
  Cliente,
  Horario,
  Produto,
  Servico,
  StatusAgendamento,
} from "./tipos";

export const ERRO_HORARIO_OCUPADO = "Este horário não está mais disponível. Escolha outro.";

/** Erro vindo das funções de agenda do banco (ex.: codigo "horario_indisponivel"). */
export class ErroAgenda extends Error {
  constructor(public codigo: string, mensagem: string) {
    super(mensagem);
  }
}

async function chamarAgenda(fn: string, args: Record<string, unknown>) {
  const { data, error } = await supabase.rpc(fn as never, args as never);
  if (error) throw new ErroAgenda("erro", "Não foi possível concluir agora. Tente novamente.");
  const r = data as unknown as RespostaAgenda;
  if (!r?.ok) throw new ErroAgenda(r?.codigo ?? "erro", r?.erro ?? "Não foi possível concluir.");
  return r;
}

interface TenantValue {
  barbearia: Barbearia;
  barbeiros: Barbeiro[];
  servicos: Servico[];
  produtos: Produto[];
  agendamentos: Agendamento[];
  clientes: Cliente[];
  horarios: Horario[];
  bloqueios: Bloqueio[];
  barbeiroHorarios: BarbeiroHorario[];
  folgas: Folga[];
  barbeiroServicos: BarbeiroServico[];
  carregando: boolean;
  recarregar: () => Promise<void>;
  salvarBarbearia: (dados: Partial<Barbearia>) => Promise<void>;
  salvarBarbeiro: (
    dados: Omit<Barbeiro, "barbearia_id" | "id"> & { id?: string | undefined },
  ) => Promise<string>;
  removerBarbeiro: (id: string) => Promise<void>;
  salvarServico: (
    dados: Omit<Servico, "barbearia_id" | "id"> & { id?: string | undefined },
  ) => Promise<string>;
  removerServico: (id: string) => Promise<void>;
  salvarProduto: (
    dados: Omit<Produto, "barbearia_id" | "id"> & { id?: string | undefined },
  ) => Promise<void>;
  removerProduto: (id: string) => Promise<void>;
  salvarCliente: (
    dados: Omit<Cliente, "barbearia_id" | "id"> & { id?: string | undefined },
  ) => Promise<void>;
  removerCliente: (id: string) => Promise<void>;
  salvarHorario: (
    dados: Omit<Horario, "barbearia_id" | "id"> & { id?: string | undefined },
  ) => Promise<void>;
  removerHorario: (id: string) => Promise<void>;
  salvarBloqueio: (dados: Omit<Bloqueio, "barbearia_id" | "id">) => Promise<void>;
  removerBloqueio: (id: string) => Promise<void>;
  salvarBarbeiroHorario: (
    dados: Omit<BarbeiroHorario, "barbearia_id" | "id"> & { id?: string | undefined },
  ) => Promise<string>;
  removerBarbeiroHorario: (id: string) => Promise<void>;
  salvarFolga: (dados: Omit<Folga, "barbearia_id" | "id"> & { id?: string | undefined }) => Promise<string>;
  removerFolga: (id: string) => Promise<void>;
  /** Define quais barbeiros fazem um serviço (com preço próprio opcional). */
  definirBarbeirosDoServico: (
    servicoId: string,
    vinculos: { barbeiro_id: string; preco: number | null }[],
  ) => Promise<void>;
  /** Define quais serviços um barbeiro faz, preservando preços próprios existentes. */
  definirServicosDoBarbeiro: (barbeiroId: string, servicoIds: string[]) => Promise<void>;
  /** Todas as escritas de agendamento passam pelas funções do banco. */
  criarAgendamento: (dados: {
    barbeiro_id: string | null;
    servico_id: string;
    itens?: ItemPedido[];
    produto_id?: string | null;
    data_hora: string;
    cliente: string;
    cliente_whatsapp?: string;
    encaixe?: boolean;
    status?: "pendente" | "confirmado";
  }) => Promise<RespostaAgenda>;
  remarcarAgendamento: (id: string, data_hora: string, encaixe?: boolean) => Promise<RespostaAgenda>;
  atualizarStatus: (id: string, status: StatusAgendamento) => Promise<void>;
  marcarLidos: (ids: string[]) => Promise<void>;
}

const TenantContext = createContext<TenantValue | null>(null);

type Tabela =
  | "barbeiros"
  | "servicos"
  | "produtos"
  | "clientes"
  | "horarios"
  | "bloqueios"
  | "barbeiro_horarios"
  | "folgas";

export interface DadosPublicos {
  barbeiros: Barbeiro[];
  servicos: Servico[];
  produtos: Produto[];
  horarios: Horario[];
  bloqueios: Bloqueio[];
  barbeiro_servicos?: BarbeiroServico[];
}

export function TenantProvider({
  barbearia,
  publico,
  children,
}: {
  barbearia: Barbearia;
  /** Página pública: dados já filtrados pelo servidor; nada é lido das tabelas. */
  publico?: DadosPublicos;
  children: ReactNode;
}) {
  const queryClient = useQueryClient();
  const chave = ["tenant", barbearia.id];

  const { data, isPending } = useQuery({
    queryKey: chave,
    enabled: !publico,
    // Novos agendamentos aparecem sozinhos, também com a aba em segundo plano (avisos sonoros).
    // Limite conhecido: relê tudo a cada 15 s; com milhares de agendamentos por loja, consultar só o que mudou.
    refetchInterval: 15_000,
    refetchIntervalInBackground: true,
    queryFn: async () => {
      const id = barbearia.id;
      const [barbeiros, servicos, produtos, clientes, agendamentos, horarios, bloqueios, bh, fg, bs] =
        await Promise.all([
          supabase.from("barbeiros").select("*").eq("barbearia_id", id).order("created_at"),
          supabase.from("servicos").select("*").eq("barbearia_id", id).order("created_at"),
          supabase.from("produtos").select("*").eq("barbearia_id", id).order("created_at"),
          supabase.from("clientes").select("*").eq("barbearia_id", id).order("nome"),
          supabase.from("agendamentos").select("*").eq("barbearia_id", id).order("data_hora"),
          supabase.from("horarios").select("*").eq("barbearia_id", id).order("dia_semana"),
          supabase.from("bloqueios").select("*").eq("barbearia_id", id).order("data"),
          supabase.from("barbeiro_horarios").select("*").eq("barbearia_id", id).order("inicio"),
          supabase
            .from("folgas")
            .select("*")
            .eq("barbearia_id", id)
            .gte("fim", new Date(Date.now() - 86400_000).toISOString())
            .order("inicio"),
          supabase.from("barbeiro_servicos").select("*").eq("barbearia_id", id),
        ]);
      // falha passageira: mantém na tela o que já estava, em vez de esvaziar a agenda
      const falha = [barbeiros, servicos, produtos, clientes, agendamentos, horarios, bloqueios, bh, fg, bs].find((r) => r.error);
      if (falha?.error) throw falha.error;
      return {
        barbeiros: (barbeiros.data ?? []) as unknown as Barbeiro[],
        servicos: (servicos.data ?? []) as unknown as Servico[],
        produtos: (produtos.data ?? []) as unknown as Produto[],
        clientes: (clientes.data ?? []) as unknown as Cliente[],
        agendamentos: (agendamentos.data ?? []) as unknown as Agendamento[],
        horarios: (horarios.data ?? []) as unknown as Horario[],
        bloqueios: (bloqueios.data ?? []) as unknown as Bloqueio[],
        barbeiroHorarios: (bh.data ?? []) as unknown as BarbeiroHorario[],
        folgas: (fg.data ?? []) as unknown as Folga[],
        barbeiroServicos: (bs.data ?? []) as unknown as BarbeiroServico[],
      };
    },
  });

  const recarregar = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ["tenant", barbearia.id] });
    await queryClient.invalidateQueries({ queryKey: ["minha-barbearia"] });
  }, [queryClient, barbearia.id]);

  const upsert = useCallback(
    (tabela: Tabela) =>
      async (dados: Record<string, unknown> & { id?: string | undefined }) => {
        const registro = { ...dados, barbearia_id: barbearia.id };
        if (!registro.id) delete registro.id;
        const { data: salvo, error } = await supabase
          .from(tabela)
          .upsert(registro as never)
          .select("id")
          .single();
        if (error) throw error;
        await recarregar();
        return (salvo as { id: string }).id;
      },
    [barbearia.id, recarregar],
  );

  const remover = useCallback(
    (tabela: Tabela) => async (id: string) => {
      const { error } = await supabase.from(tabela).delete().eq("id", id);
      if (error) throw error;
      await recarregar();
    },
    [recarregar],
  );

  const value = useMemo<TenantValue>(
    () => ({
      barbearia,
      barbeiros: publico?.barbeiros ?? data?.barbeiros ?? [],
      servicos: publico?.servicos ?? data?.servicos ?? [],
      produtos: publico?.produtos ?? data?.produtos ?? [],
      clientes: data?.clientes ?? [],
      agendamentos: data?.agendamentos ?? [],
      horarios: publico?.horarios ?? data?.horarios ?? [],
      bloqueios: publico?.bloqueios ?? data?.bloqueios ?? [],
      barbeiroHorarios: data?.barbeiroHorarios ?? [],
      folgas: data?.folgas ?? [],
      barbeiroServicos: publico?.barbeiro_servicos ?? data?.barbeiroServicos ?? [],
      carregando: publico ? false : isPending,
      recarregar,
      salvarBarbearia: async (dados) => {
        const { error } = await supabase
          .from("barbearias")
          .update(dados as never)
          .eq("id", barbearia.id);
        if (error) throw error;
        await recarregar();
      },
      salvarBarbeiro: upsert("barbeiros"),
      removerBarbeiro: remover("barbeiros"),
      salvarServico: upsert("servicos"),
      removerServico: remover("servicos"),
      salvarProduto: upsert("produtos") as unknown as TenantValue["salvarProduto"],
      removerProduto: remover("produtos"),
      salvarCliente: upsert("clientes") as unknown as TenantValue["salvarCliente"],
      removerCliente: remover("clientes"),
      salvarHorario: upsert("horarios") as unknown as TenantValue["salvarHorario"],
      removerHorario: remover("horarios"),
      salvarBloqueio: upsert("bloqueios") as unknown as TenantValue["salvarBloqueio"],
      removerBloqueio: remover("bloqueios"),
      salvarBarbeiroHorario: upsert("barbeiro_horarios") as unknown as TenantValue["salvarBarbeiroHorario"],
      removerBarbeiroHorario: remover("barbeiro_horarios"),
      salvarFolga: upsert("folgas") as unknown as TenantValue["salvarFolga"],
      removerFolga: remover("folgas"),
      definirBarbeirosDoServico: async (servicoId, vinculos) => {
        const { error: e1 } = await supabase.from("barbeiro_servicos").delete().eq("servico_id", servicoId);
        if (e1) throw e1;
        if (vinculos.length) {
          const { error } = await supabase.from("barbeiro_servicos").insert(
            vinculos.map((v) => ({ ...v, servico_id: servicoId, barbearia_id: barbearia.id })),
          );
          if (error) throw error;
        }
        await recarregar();
      },
      definirServicosDoBarbeiro: async (barbeiroId, servicoIds) => {
        const { data: lidos, error: e0 } = await supabase
          .from("barbeiro_servicos")
          .select("servico_id")
          .eq("barbeiro_id", barbeiroId);
        if (e0) throw e0;
        const atuais = (lidos ?? []) as { servico_id: string }[];
        const remover = atuais.filter((v) => !servicoIds.includes(v.servico_id)).map((v) => v.servico_id);
        if (remover.length) {
          const { error } = await supabase
            .from("barbeiro_servicos")
            .delete()
            .eq("barbeiro_id", barbeiroId)
            .in("servico_id", remover);
          if (error) throw error;
        }
        const novos = servicoIds.filter((id) => !atuais.some((v) => v.servico_id === id));
        if (novos.length) {
          const { error } = await supabase.from("barbeiro_servicos").upsert(
            novos.map((servico_id) => ({ barbeiro_id: barbeiroId, servico_id, barbearia_id: barbearia.id })),
            { onConflict: "barbeiro_id,servico_id", ignoreDuplicates: true },
          );
          if (error) throw error;
        }
        await recarregar();
      },
      criarAgendamento: async (dados) => {
        const r = await chamarAgenda("painel_criar_agendamento", {
          _barbearia_id: barbearia.id,
          _barbeiro_id: dados.barbeiro_id,
          _servico_id: dados.servico_id,
          _produto_id: dados.produto_id ?? null,
          _data_hora: dados.data_hora,
          _cliente: dados.cliente,
          _whatsapp: dados.cliente_whatsapp ?? "",
          _encaixe: dados.encaixe ?? false,
          _status: dados.status ?? "confirmado",
          ...(dados.itens ? { _itens: dados.itens } : {}),
        });
        await recarregar();
        return r;
      },
      remarcarAgendamento: async (id, data_hora, encaixe = false) => {
        const r = await chamarAgenda("painel_remarcar_agendamento", {
          _id: id,
          _data_hora: data_hora,
          _encaixe: encaixe,
        });
        await recarregar();
        return r;
      },
      atualizarStatus: async (id, status) => {
        await chamarAgenda("painel_atualizar_status", { _id: id, _status: status });
        await recarregar();
      },
      marcarLidos: async (ids) => {
        if (ids.length === 0) return;
        const { error } = await supabase.rpc("painel_marcar_lidos", { _ids: ids });
        if (error) throw error;
        await recarregar();
      },
    }),
    [barbearia, publico, data, isPending, upsert, remover, recarregar],
  );

  return (
    <TenantContext.Provider value={value}>
      <div style={{ ["--brand" as string]: barbearia.cor_destaque }}>{children}</div>
    </TenantContext.Provider>
  );
}

export function useTermos() {
  return termos(useTenant().barbearia.segmento);
}

export function useTenant() {
  const ctx = useContext(TenantContext);
  if (!ctx) throw new Error("useTenant precisa estar dentro de TenantProvider");
  return ctx;
}
