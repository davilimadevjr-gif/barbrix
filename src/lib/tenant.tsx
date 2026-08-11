import { createContext, useContext, useMemo, type ReactNode } from "react";
import {
  agendamentos,
  barbeiros,
  byTenant,
  clientes,
  produtos,
  servicos,
  type Barbearia,
} from "./mock-data";

// Na Fase 2 este contexto será alimentado por uma consulta ao Supabase
// (select * from barbearias where slug = :slug) com RLS por barbearia_id.
interface TenantValue {
  barbearia: Barbearia;
  barbeiros: ReturnType<typeof byTenant<(typeof barbeiros)[number]>>;
  servicos: ReturnType<typeof byTenant<(typeof servicos)[number]>>;
  produtos: ReturnType<typeof byTenant<(typeof produtos)[number]>>;
  agendamentos: ReturnType<typeof byTenant<(typeof agendamentos)[number]>>;
  clientes: ReturnType<typeof byTenant<(typeof clientes)[number]>>;
}

const TenantContext = createContext<TenantValue | null>(null);

export function TenantProvider({
  barbearia,
  children,
}: {
  barbearia: Barbearia;
  children: ReactNode;
}) {
  const value = useMemo<TenantValue>(
    () => ({
      barbearia,
      barbeiros: byTenant(barbeiros, barbearia.id),
      servicos: byTenant(servicos, barbearia.id),
      produtos: byTenant(produtos, barbearia.id),
      agendamentos: byTenant(agendamentos, barbearia.id),
      clientes: byTenant(clientes, barbearia.id),
    }),
    [barbearia],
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