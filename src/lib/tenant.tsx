import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  agendamentos as agendamentosMock,
  barbeiros as barbeirosMock,
  byTenant,
  clientes as clientesMock,
  produtos as produtosMock,
  servicos as servicosMock,
  type Agendamento,
  type Barbearia,
  type Barbeiro,
  type Cliente,
  type Produto,
  type Servico,
  type StatusAgendamento,
} from "./mock-data";

// Store local (Fase 1). Na Fase 2 cada lista vira uma consulta ao Supabase
// com RLS por barbearia_id e as funções abaixo viram mutations.
interface TenantValue {
  barbearia: Barbearia;
  barbeiros: Barbeiro[];
  servicos: Servico[];
  produtos: Produto[];
  agendamentos: Agendamento[];
  clientes: Cliente[];
  salvarBarbearia: (dados: Partial<Barbearia>) => void;
  salvarBarbeiro: (dados: Omit<Barbeiro, "barbearia_id" | "id"> & { id?: string | undefined }) => void;
  removerBarbeiro: (id: string) => void;
  salvarServico: (dados: Omit<Servico, "barbearia_id" | "id"> & { id?: string | undefined }) => void;
  removerServico: (id: string) => void;
  salvarProduto: (dados: Omit<Produto, "barbearia_id" | "id"> & { id?: string | undefined }) => void;
  removerProduto: (id: string) => void;
  salvarCliente: (dados: Omit<Cliente, "barbearia_id" | "id"> & { id?: string | undefined }) => void;
  removerCliente: (id: string) => void;
  criarAgendamento: (dados: Omit<Agendamento, "id" | "barbearia_id">) => void;
  atualizarStatus: (id: string, status: StatusAgendamento) => void;
  removerAgendamento: (id: string) => void;
}

const TenantContext = createContext<TenantValue | null>(null);

const novoId = (prefixo: string) =>
  `${prefixo}_${Math.random().toString(36).slice(2, 8)}`;

interface Estado {
  barbearia: Barbearia;
  barbeiros: Barbeiro[];
  servicos: Servico[];
  produtos: Produto[];
  agendamentos: Agendamento[];
  clientes: Cliente[];
}

function estadoInicial(barbearia: Barbearia): Estado {
  return {
    barbearia,
    barbeiros: byTenant(barbeirosMock, barbearia.id),
    servicos: byTenant(servicosMock, barbearia.id),
    produtos: byTenant(produtosMock, barbearia.id),
    agendamentos: byTenant(agendamentosMock, barbearia.id),
    clientes: byTenant(clientesMock, barbearia.id),
  };
}

export function TenantProvider({
  barbearia,
  children,
}: {
  barbearia: Barbearia;
  children: ReactNode;
}) {
  const chave = `barbrix:${barbearia.id}`;
  const [estado, setEstado] = useState<Estado>(() => estadoInicial(barbearia));

  // Hidrata do localStorage depois do mount (evita mismatch de SSR) para que
  // as edições do painel apareçam também na página pública.
  useEffect(() => {
    try {
      const salvo = localStorage.getItem(chave);
      if (salvo) setEstado({ ...estadoInicial(barbearia), ...JSON.parse(salvo) });
    } catch {
      /* ignora storage indisponível */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);

  const atualizar = useCallback(
    (fn: (e: Estado) => Estado) =>
      setEstado((e) => {
        const proximo = fn(e);
        try {
          localStorage.setItem(chave, JSON.stringify(proximo));
        } catch {
          /* ignora storage indisponível */
        }
        return proximo;
      }),
    [chave],
  );

  const upsert = useCallback(
    <T extends { id: string; barbearia_id: string }>(
      lista: keyof Estado,
      prefixo: string,
    ) =>
      (dados: Omit<T, "barbearia_id" | "id"> & { id?: string | undefined }) =>
        atualizar((e) => {
          const atual = e[lista] as unknown as T[];
          const id = dados.id ?? novoId(prefixo);
          const item = { ...dados, id, barbearia_id: e.barbearia.id } as T;
          const existe = atual.some((i) => i.id === id);
          return {
            ...e,
            [lista]: existe ? atual.map((i) => (i.id === id ? item : i)) : [...atual, item],
          };
        }),
    [atualizar],
  );

  const remover = useCallback(
    (lista: keyof Estado) => (id: string) =>
      atualizar((e) => ({
        ...e,
        [lista]: (e[lista] as unknown as { id: string }[]).filter((i) => i.id !== id),
      })),
    [atualizar],
  );

  const value = useMemo<TenantValue>(
    () => ({
      ...estado,
      salvarBarbearia: (dados) =>
        atualizar((e) => ({ ...e, barbearia: { ...e.barbearia, ...dados } })),
      salvarBarbeiro: upsert<Barbeiro>("barbeiros", "brb"),
      removerBarbeiro: remover("barbeiros"),
      salvarServico: upsert<Servico>("servicos", "srv"),
      removerServico: remover("servicos"),
      salvarProduto: upsert<Produto>("produtos", "prd"),
      removerProduto: remover("produtos"),
      salvarCliente: upsert<Cliente>("clientes", "cli"),
      removerCliente: remover("clientes"),
      criarAgendamento: (dados) =>
        atualizar((e) => ({
          ...e,
          agendamentos: [
            ...e.agendamentos,
            { ...dados, id: novoId("agd"), barbearia_id: e.barbearia.id },
          ],
        })),
      atualizarStatus: (id, status) =>
        atualizar((e) => ({
          ...e,
          agendamentos: e.agendamentos.map((a) => (a.id === id ? { ...a, status } : a)),
        })),
      removerAgendamento: remover("agendamentos"),
    }),
    [estado, atualizar, upsert, remover],
  );

  return (
    <TenantContext.Provider value={value}>
      <div style={{ ["--brand" as string]: estado.barbearia.cor_destaque }}>{children}</div>
    </TenantContext.Provider>
  );
}

export function useTenant() {
  const ctx = useContext(TenantContext);
  if (!ctx) throw new Error("useTenant precisa estar dentro de TenantProvider");
  return ctx;
}
