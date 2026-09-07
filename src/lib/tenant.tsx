import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type {
  Agendamento,
  Barbearia,
  Barbeiro,
  Cliente,
  Produto,
  Servico,
  StatusAgendamento,
} from "./mock-data";

// Dados reais do Lovable Cloud, isolados por barbearia (RLS por barbearia_id).
interface TenantValue {
  barbearia: Barbearia;
  barbeiros: Barbeiro[];
  servicos: Servico[];
  produtos: Produto[];
  agendamentos: Agendamento[];
  clientes: Cliente[];
  carregando: boolean;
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
  criarAgendamento: (
    dados: Omit<Agendamento, "id" | "barbearia_id"> & { cliente_whatsapp?: string },
  ) => Promise<void>;
  atualizarStatus: (id: string, status: StatusAgendamento) => Promise<void>;
  removerAgendamento: (id: string) => Promise<void>;
}

const TenantContext = createContext<TenantValue | null>(null);

type Tabela = "barbeiros" | "servicos" | "produtos" | "clientes" | "agendamentos";

export function TenantProvider({
  barbearia,
  children,
}: {
  barbearia: Barbearia;
  children: ReactNode;
}) {
  const queryClient = useQueryClient();
  const chave = ["tenant", barbearia.id];

  const { data, isPending } = useQuery({
    queryKey: chave,
    queryFn: async () => {
      const id = barbearia.id;
      const [barbeiros, servicos, produtos, clientes, agendamentos] = await Promise.all([
        supabase.from("barbeiros").select("*").eq("barbearia_id", id).order("created_at"),
        supabase.from("servicos").select("*").eq("barbearia_id", id).order("created_at"),
        supabase.from("produtos").select("*").eq("barbearia_id", id).order("created_at"),
        supabase.from("clientes").select("*").eq("barbearia_id", id).order("nome"),
        supabase.from("agendamentos").select("*").eq("barbearia_id", id).order("data_hora"),
      ]);
      return {
        barbeiros: (barbeiros.data ?? []) as unknown as Barbeiro[],
        servicos: (servicos.data ?? []) as unknown as Servico[],
        produtos: (produtos.data ?? []) as unknown as Produto[],
        clientes: (clientes.data ?? []) as unknown as Cliente[],
        agendamentos: (agendamentos.data ?? []) as unknown as Agendamento[],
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
      barbeiros: data?.barbeiros ?? [],
      servicos: data?.servicos ?? [],
      produtos: data?.produtos ?? [],
      clientes: data?.clientes ?? [],
      agendamentos: data?.agendamentos ?? [],
      carregando: isPending,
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
      criarAgendamento: async (dados) => {
        const { error } = await supabase
          .from("agendamentos")
          .insert({ ...dados, barbearia_id: barbearia.id } as never);
        if (error) throw error;
        await recarregar();
      },
      atualizarStatus: async (id, status) => {
        const { error } = await supabase.from("agendamentos").update({ status }).eq("id", id);
        if (error) throw error;
        await recarregar();
      },
      removerAgendamento: remover("agendamentos"),
    }),
    [barbearia, data, isPending, upsert, remover, recarregar],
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
