CREATE TABLE public.configuracao_sistema (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  acesso_livre boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.configuracao_sistema TO service_role;
ALTER TABLE public.configuracao_sistema ENABLE ROW LEVEL SECURITY;
INSERT INTO public.configuracao_sistema (id, acesso_livre) VALUES (true, true);

CREATE OR REPLACE FUNCTION public.acesso_livre() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce((SELECT acesso_livre FROM public.configuracao_sistema WHERE id), false);
$$;

CREATE OR REPLACE FUNCTION public.acesso_barbearia(_id uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE
    WHEN public.acesso_livre() THEN 'liberado'
    WHEN a.id IS NULL THEN 'liberado'
    WHEN a.status = 'trialing' AND coalesce(a.trial_ends_at, a.current_period_end, now() + interval '1 day') > now() THEN 'liberado'
    WHEN a.status = 'active' THEN 'liberado'
    WHEN a.status = 'past_due' AND coalesce(a.past_due_desde, now()) > now() - interval '5 days' THEN 'carencia'
    ELSE 'leitura' END
  FROM (SELECT _id AS bid) x LEFT JOIN public.assinaturas a ON a.barbearia_id = x.bid;
$$;

CREATE OR REPLACE FUNCTION public.limites_barbearia(_id uuid) RETURNS public.planos_limites
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.* FROM public.planos_limites p
  WHERE p.plano = CASE WHEN public.acesso_livre() AND EXISTS (SELECT 1 FROM public.planos_limites WHERE plano = 'pro') THEN 'pro'
    ELSE coalesce((SELECT plano FROM public.planos_limites WHERE plano = public.plano_vigente(_id)), 'mensal') END;
$$;

CREATE OR REPLACE FUNCTION public.situacao_assinatura(_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.owns_barbearia(_id) AND NOT public.has_role(auth.uid(), 'admin') THEN RETURN NULL; END IF;
  RETURN jsonb_build_object(
    'acesso', public.acesso_barbearia(_id),
    'acesso_livre', public.acesso_livre(),
    'plano_vigente', public.plano_vigente(_id),
    'limites', to_jsonb(public.limites_barbearia(_id)),
    'barbeiros_ativos', (SELECT count(*) FROM public.barbeiros WHERE barbearia_id = _id AND ativo),
    'assinatura', (SELECT to_jsonb(a) - 'stripe_customer_id' FROM public.assinaturas a WHERE a.barbearia_id = _id));
END; $$;