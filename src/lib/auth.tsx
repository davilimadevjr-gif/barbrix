import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import type { Barbearia } from "./mock-data";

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
