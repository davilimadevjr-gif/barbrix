import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  type ReactNode,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type {
  Agendamento,
  Barbearia,
  Barbeiro,
  Bloqueio,
  Cliente,
  Horario,
  Produto,
  Servico,
  StatusAgendamento,
} from "./tipos";

export const ERRO_HORARIO_OCUPADO = "Este horário já está reservado. Escolha outro.";

interface TenantValue {
  barbearia: Barbearia;
  barbeiros: Barbeiro[];
  servicos: Servico[];
  produtos: Produto[];
  agendamentos: Agendamento[];
  clientes: Cliente[];
  horarios: Horario[];
  bloqueios: Bloqueio[];
  carregando: boolean;
  recarregar: () => Promise<void>;
  salvarBarbearia: (dados: Partial<Barbearia>) => Promise<void>;
  salvarBarbeiro: (
    dados: Omit<Barbeiro, "barbearia_id" | "id"> & { id?: string | undefined },
  ) => Promise<void>;
  removerBarbeiro: (id: string) => Promise<void>;
  salvarServico: (
    dados: Omit<Servico, "barbearia_id" | "id"> & { id?: string | undefined },
  ) => Promise<void>;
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
  criarAgendamento: (
    dados: Omit<Agendamento, "id" | "barbearia_id" | "lido"> & { cliente_whatsapp?: string },
  ) => Promise<void>;
  atualizarStatus: (id: string, status: StatusAgendamento) => Promise<void>;
  marcarLidos: (ids: string[]) => Promise<void>;
  removerAgendamento: (id: string) => Promise<void>;
}

const TenantContext = createContext<TenantValue | null>(null);

type Tabela =
  | "barbeiros"
  | "servicos"
  | "produtos"
  | "clientes"
  | "agendamentos"
  | "horarios"
  | "bloqueios";

export interface DadosPublicos {
  barbeiros: Barbeiro[];
  servicos: Servico[];
  produtos: Produto[];
  horarios: Horario[];
  bloqueios: Bloqueio[];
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
    queryFn: async () => {
      const id = barbearia.id;
      const [barbeiros, servicos, produtos, clientes, agendamentos, horarios, bloqueios] =
        await Promise.all([
          supabase.from("barbeiros").select("*").eq("barbearia_id", id).order("created_at"),
          supabase.from("servicos").select("*").eq("barbearia_id", id).order("created_at"),
          supabase.from("produtos").select("*").eq("barbearia_id", id).order("created_at"),
          supabase.from("clientes").select("*").eq("barbearia_id", id).order("nome"),
          supabase.from("agendamentos").select("*").eq("barbearia_id", id).order("data_hora"),
          supabase.from("horarios").select("*").eq("barbearia_id", id).order("dia_semana"),
          supabase.from("bloqueios").select("*").eq("barbearia_id", id).order("data"),
        ]);
      return {
        barbeiros: (barbeiros.data ?? []) as unknown as Barbeiro[],
        servicos: (servicos.data ?? []) as unknown as Servico[],
        produtos: (produtos.data ?? []) as unknown as Produto[],
        clientes: (clientes.data ?? []) as unknown as Cliente[],
        agendamentos: (agendamentos.data ?? []) as unknown as Agendamento[],
        horarios: (horarios.data ?? []) as unknown as Horario[],
        bloqueios: (bloqueios.data ?? []) as unknown as Bloqueio[],
      };
    },
  });

  const recarregar = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ["tenant", barbearia.id] });
    await queryClient.invalidateQueries({ queryKey: ["minha-barbearia"] });
  }, [queryClient, barbearia.id]);

  // Mantém a agenda sempre igual ao banco (novos agendamentos aparecem sozinhos).
  useEffect(() => {
    if (publico) return;
    const canal = supabase
      .channel(`agenda-${barbearia.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "agendamentos",
          filter: `barbearia_id=eq.${barbearia.id}`,
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ["tenant", barbearia.id] });
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(canal);
    };
  }, [barbearia.id, queryClient, publico]);

  const upsert = useCallback(
    (tabela: Tabela) =>
      async (dados: Record<string, unknown> & { id?: string | undefined }) => {
        const registro = { ...dados, barbearia_id: barbearia.id };
        if (!registro.id) delete registro.id;
        const { error } = await supabase.from(tabela).upsert(registro as never);
        if (error) throw error;
        await recarregar();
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
      salvarProduto: upsert("produtos"),
      removerProduto: remover("produtos"),
      salvarCliente: upsert("clientes"),
      removerCliente: remover("clientes"),
      salvarHorario: upsert("horarios"),
      removerHorario: remover("horarios"),
      salvarBloqueio: upsert("bloqueios") as TenantValue["salvarBloqueio"],
      removerBloqueio: remover("bloqueios"),
      criarAgendamento: async (dados) => {
        const { error } = await supabase
          .from("agendamentos")
          .insert({ ...dados, barbearia_id: barbearia.id } as never);
        if (error) {
          if (error.code === "23505") throw new Error(ERRO_HORARIO_OCUPADO);
          throw error;
        }
        await recarregar();
      },
      atualizarStatus: async (id, status) => {
        const { error } = await supabase.from("agendamentos").update({ status }).eq("id", id);
        if (error) throw error;
        await recarregar();
      },
      marcarLidos: async (ids) => {
        if (ids.length === 0) return;
        const { error } = await supabase
          .from("agendamentos")
          .update({ lido: true })
          .in("id", ids);
        if (error) throw error;
        await recarregar();
      },
      removerAgendamento: remover("agendamentos"),
    }),
    [barbearia, publico, data, isPending, upsert, remover, recarregar],
  );

  return (
    <TenantContext.Provider value={value}>
      <div style={{ ["--brand" as string]: barbearia.cor_destaque }}>{children}</div>
    </TenantContext.Provider>
  );
}

export function useTenant() {
  const ctx = useContext(TenantContext);
  if (!ctx) throw new Error("useTenant precisa estar dentro de TenantProvider");
  return ctx;
}
