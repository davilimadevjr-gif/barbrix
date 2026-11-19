CREATE OR REPLACE FUNCTION public.acesso_barbearia(_id uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE
    WHEN a.id IS NULL THEN 'liberado'
    WHEN a.status = 'trialing' AND coalesce(a.trial_ends_at, a.current_period_end, now() + interval '1 day') > now() THEN 'liberado'
    WHEN a.status = 'active' THEN 'liberado'
    WHEN a.status = 'past_due' AND coalesce(a.past_due_desde, now()) > now() - interval '5 days' THEN 'carencia'
    ELSE 'leitura' END
  FROM (SELECT _id AS bid) x LEFT JOIN public.assinaturas a ON a.barbearia_id = x.bid;
$$;