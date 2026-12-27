-- Painel adm da plataforma: situação e consumo de IA por cliente, com ajustes manuais.
CREATE TABLE public.admin_ajustes (
  barbearia_id uuid PRIMARY KEY REFERENCES public.barbearias(id) ON DELETE CASCADE,
  acesso text CHECK (acesso IN ('bloqueado', 'liberado')),          -- NULL = segue a assinatura
  ia_conversas_mes integer CHECK (ia_conversas_mes BETWEEN 0 AND 1000000), -- NULL = segue o plano
  atualizado_por uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.admin_ajustes TO service_role;
ALTER TABLE public.admin_ajustes ENABLE ROW LEVEL SECURITY; -- sem policies: só pelas funções abaixo

-- Preço do modelo em US$ por 1 milhão de tokens (varia por modelo; quem administra informa)
ALTER TABLE public.configuracao_sistema
  ADD COLUMN ia_preco_entrada numeric CHECK (ia_preco_entrada >= 0),
  ADD COLUMN ia_preco_saida numeric CHECK (ia_preco_saida >= 0);

CREATE INDEX idx_ia_chamadas_data ON public.ia_chamadas (created_at);

CREATE OR REPLACE FUNCTION public.acesso_barbearia(_id uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE
    WHEN aj.acesso = 'bloqueado' THEN 'leitura'
    WHEN aj.acesso = 'liberado' THEN 'liberado'
    WHEN public.acesso_livre() THEN 'liberado'
    WHEN a.id IS NULL THEN 'liberado'
    WHEN a.status = 'trialing' AND coalesce(a.trial_ends_at, a.current_period_end, now() + interval '1 day') > now() THEN 'liberado'
    WHEN a.status = 'active' THEN 'liberado'
    WHEN a.status = 'past_due' AND coalesce(a.past_due_desde, now()) > now() - interval '5 days' THEN 'carencia'
    ELSE 'leitura' END
  FROM (SELECT _id AS bid) x
  LEFT JOIN public.assinaturas a ON a.barbearia_id = x.bid
  LEFT JOIN public.admin_ajustes aj ON aj.barbearia_id = x.bid;
$$;

CREATE OR REPLACE FUNCTION public.limites_barbearia(_id uuid) RETURNS public.planos_limites
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE l public.planos_limites; v_ia integer;
BEGIN
  SELECT p.* INTO l FROM public.planos_limites p
  WHERE p.plano = CASE WHEN public.acesso_livre() AND EXISTS (SELECT 1 FROM public.planos_limites WHERE plano = 'pro') THEN 'pro'
    ELSE coalesce((SELECT plano FROM public.planos_limites WHERE plano = public.plano_vigente(_id)), 'mensal') END;
  SELECT ia_conversas_mes INTO v_ia FROM public.admin_ajustes WHERE barbearia_id = _id;
  IF v_ia IS NOT NULL THEN l.ia_conversas_mes := v_ia; END IF;
  RETURN l;
END; $$;

-- Tudo o que a tela do adm mostra, para o mês pedido
-- Limite conhecido: soma ia_chamadas na hora; se passar de milhões de linhas por mês, guardar um resumo diário.
CREATE FUNCTION public.admin_painel(_mes date) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_ini timestamptz := date_trunc('month', _mes::timestamp) AT TIME ZONE 'America/Sao_Paulo';
  v_fim timestamptz := (date_trunc('month', _mes::timestamp) + interval '1 month') AT TIME ZONE 'America/Sao_Paulo';
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Sem acesso.' USING ERRCODE = '42501'; END IF;
  RETURN jsonb_build_object(
    'acesso_livre', public.acesso_livre(),
    'preco', (SELECT jsonb_build_object('entrada', ia_preco_entrada, 'saida', ia_preco_saida) FROM public.configuracao_sistema WHERE id),
    'clientes', coalesce((SELECT jsonb_agg(jsonb_build_object(
      'id', b.id, 'nome', b.nome, 'slug', b.slug, 'criado_em', b.created_at,
      'email', (SELECT u.email FROM auth.users u WHERE u.id = b.owner_id),
      'plano', s.plano, 'assinatura', s.status,
      'acesso', public.acesso_barbearia(b.id), 'ajuste', aj.acesso,
      'ia_ativa', coalesce((SELECT ativo FROM public.ia_config WHERE barbearia_id = b.id), false),
      'ia_limite', (public.limites_barbearia(b.id)).ia_conversas_mes, 'ia_limite_ajuste', aj.ia_conversas_mes,
      'ia_conversas', coalesce((SELECT conversas FROM public.ia_uso_mensal WHERE barbearia_id = b.id AND mes = date_trunc('month', _mes::timestamp)::date), 0),
      'whatsapp', (SELECT CASE WHEN w.metodo <> 'qrcode' THEN NULL WHEN w.verificado_em IS NOT NULL THEN 'conectado' WHEN w.ultimo_erro IS NOT NULL THEN 'caiu' END FROM public.whatsapp_config w WHERE w.barbearia_id = b.id),
      'agendamentos', (SELECT count(*) FROM public.agendamentos a WHERE a.barbearia_id = b.id AND a.created_at >= v_ini AND a.created_at < v_fim),
      'chamadas', coalesce(t.chamadas, 0), 'falhas', coalesce(t.falhas, 0),
      'tokens_entrada', coalesce(t.entrada, 0), 'tokens_saida', coalesce(t.saida, 0)
    ) ORDER BY coalesce(t.entrada, 0) + coalesce(t.saida, 0) DESC, b.nome)
    FROM public.barbearias b
    LEFT JOIN public.assinaturas s ON s.barbearia_id = b.id
    LEFT JOIN public.admin_ajustes aj ON aj.barbearia_id = b.id
    LEFT JOIN (SELECT barbearia_id, count(*) chamadas, count(*) FILTER (WHERE NOT ok) falhas, sum(tokens_entrada) entrada, sum(tokens_saida) saida
      FROM public.ia_chamadas WHERE tipo = 'modelo' AND created_at >= v_ini AND created_at < v_fim GROUP BY 1) t ON t.barbearia_id = b.id), '[]'::jsonb));
END; $$;

CREATE FUNCTION public.admin_ajustar(_barbearia_id uuid, _acesso text, _ia_conversas_mes integer) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Sem acesso.' USING ERRCODE = '42501'; END IF;
  INSERT INTO public.admin_ajustes (barbearia_id, acesso, ia_conversas_mes, atualizado_por) VALUES (_barbearia_id, _acesso, _ia_conversas_mes, auth.uid())
  ON CONFLICT (barbearia_id) DO UPDATE SET acesso = excluded.acesso, ia_conversas_mes = excluded.ia_conversas_mes, atualizado_por = excluded.atualizado_por, updated_at = now();
END; $$;

CREATE FUNCTION public.admin_preco_ia(_entrada numeric, _saida numeric) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Sem acesso.' USING ERRCODE = '42501'; END IF;
  UPDATE public.configuracao_sistema SET ia_preco_entrada = _entrada, ia_preco_saida = _saida, updated_at = now() WHERE id;
END; $$;

REVOKE ALL ON FUNCTION public.admin_painel(date), public.admin_ajustar(uuid, text, integer), public.admin_preco_ia(numeric, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_painel(date), public.admin_ajustar(uuid, text, integer), public.admin_preco_ia(numeric, numeric) TO authenticated;
