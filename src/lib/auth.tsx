import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import type { Barbearia } from "./tipos";

export function useSessao() {
  const [session, setSession] = useState<Session | null>(null);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setCarregando(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  return { session, user: session?.user ?? null as User | null, carregando };
}

/** Só para mostrar ou esconder telas; quem barra de verdade é o banco. */
export function useEhAdm(userId: string | undefined) {
  return useQuery({
    queryKey: ["admin", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data } = await supabase.from("user_roles").select("role").eq("user_id", userId!).eq("role", "admin").maybeSingle();
      return !!data;
    },
  });
}

export function useMinhaBarbearia(userId: string | undefined) {
  return useQuery({
    queryKey: ["minha-barbearia", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("barbearias")
        .select("*")
        .eq("owner_id", userId!)
        .order("created_at")
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return (data ?? null) as unknown as Barbearia | null;
    },
  });
}
