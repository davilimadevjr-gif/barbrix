CREATE TABLE public.planos_limites (
  plano text PRIMARY KEY,
  nome text NOT NULL,
  max_barbeiros integer,
  ia_conversas_mes integer NOT NULL DEFAULT 0,
  relatorios boolean NOT NULL DEFAULT false,
  comissao_automatica boolean NOT NULL DEFAULT false,
  multi_unidades boolean NOT NULL DEFAULT false,
  atendente_ia boolean NOT NULL DEFAULT false,
  dias_trial integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.planos_limites TO authenticated;
GRANT UPDATE ON public.planos_limites TO authenticated;
GRANT ALL ON public.planos_limites TO service_role;
ALTER TABLE public.planos_limites ENABLE ROW LEVEL SECURITY;
CREATE POLICY planos_limites_ler ON public.planos_limites FOR SELECT TO authenticated USING (true);
CREATE POLICY planos_limites_admin ON public.planos_limites FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
INSERT INTO public.planos_limites (plano, nome, max_barbeiros, ia_conversas_mes, relatorios, comissao_automatica, multi_unidades, atendente_ia, dias_trial) VALUES
  ('trial', 'Teste grátis', NULL, 50, true, true, true, true, 7),
  ('mensal', 'Mensal', 5, 100, false, false, false, true, 0),
  ('pro', 'Pro', NULL, 1000, true, true, true, true, 0);

CREATE TABLE public.assinaturas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbearia_id uuid NOT NULL UNIQUE REFERENCES public.barbearias(id) ON DELETE CASCADE,
  stripe_customer_id text,
  stripe_subscription_id text UNIQUE,
  price_id text,
  plano text NOT NULL DEFAULT 'trial',
  status text NOT NULL DEFAULT 'trialing',
  trial_ends_at timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean NOT NULL DEFAULT false,
  past_due_desde timestamptz,
  environment text NOT NULL DEFAULT 'sandbox',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.assinaturas TO authenticated;
GRANT ALL ON public.assinaturas TO service_role;
ALTER TABLE public.assinaturas ENABLE ROW LEVEL SECURITY;
CREATE POLICY assinaturas_dono_ler ON public.assinaturas FOR SELECT TO authenticated
  USING (public.owns_barbearia(barbearia_id) OR public.has_role(auth.uid(), 'admin'));

CREATE TABLE public.stripe_eventos (
  id text PRIMARY KEY,
  tipo text NOT NULL,
  ambiente text NOT NULL,
  processado_em timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.stripe_eventos TO service_role;
ALTER TABLE public.stripe_eventos ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.barbeiros ADD COLUMN IF NOT EXISTS ativo boolean NOT NULL DEFAULT true;

-- Situação de acesso: liberado | carencia | leitura
CREATE OR REPLACE FUNCTION public.acesso_barbearia(_id uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE
    WHEN a.id IS NULL THEN 'liberado'
    WHEN a.status = 'trialing' AND coalesce(a.trial_ends_at, a.current_period_end, now() + interval '1 day') > now() THEN 'liberado'
    WHEN a.status = 'active' THEN 'liberado'
    WHEN a.status = 'past_due' AND coalesce(a.past_due_desde, now()) > now() - interval '5 days' THEN 'carencia'
    WHEN a.status = 'canceled' AND a.current_period_end > now() THEN 'liberado'
    ELSE 'leitura' END
  FROM (SELECT _id AS bid) x LEFT JOIN public.assinaturas a ON a.barbearia_id = x.bid;
$$;

CREATE OR REPLACE FUNCTION public.plano_vigente(_id uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce((SELECT CASE WHEN a.stripe_subscription_id IS NULL THEN 'trial' ELSE a.plano END
    FROM public.assinaturas a WHERE a.barbearia_id = _id), 'mensal');
$$;

CREATE OR REPLACE FUNCTION public.limites_barbearia(_id uuid) RETURNS public.planos_limites
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.* FROM public.planos_limites p
  WHERE p.plano = coalesce((SELECT plano FROM public.planos_limites WHERE plano = public.plano_vigente(_id)), 'mensal');
$$;

CREATE OR REPLACE FUNCTION public.recurso_liberado(_id uuid, _recurso text) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE l public.planos_limites;
BEGIN
  l := public.limites_barbearia(_id);
  IF public.acesso_barbearia(_id) = 'leitura' THEN RETURN false; END IF;
  RETURN CASE _recurso WHEN 'relatorios' THEN l.relatorios WHEN 'comissao_automatica' THEN l.comissao_automatica
    WHEN 'multi_unidades' THEN l.multi_unidades WHEN 'atendente_ia' THEN l.atendente_ia ELSE false END;
END; $$;

CREATE OR REPLACE FUNCTION public.situacao_assinatura(_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.owns_barbearia(_id) AND NOT public.has_role(auth.uid(), 'admin') THEN RETURN NULL; END IF;
  RETURN jsonb_build_object(
    'acesso', public.acesso_barbearia(_id),
    'plano_vigente', public.plano_vigente(_id),
    'limites', to_jsonb(public.limites_barbearia(_id)),
    'barbeiros_ativos', (SELECT count(*) FROM public.barbeiros WHERE barbearia_id = _id AND ativo),
    'assinatura', (SELECT to_jsonb(a) - 'stripe_customer_id' FROM public.assinaturas a WHERE a.barbearia_id = _id));
END; $$;

-- Carência e espelho do plano em barbearias
CREATE OR REPLACE FUNCTION public.assinaturas_antes() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.status = 'past_due' THEN NEW.past_due_desde := coalesce(NEW.past_due_desde, now());
  ELSE NEW.past_due_desde := NULL; END IF;
  NEW.updated_at := now();
  RETURN NEW;
END; $$;
CREATE TRIGGER assinaturas_antes BEFORE INSERT OR UPDATE ON public.assinaturas FOR EACH ROW EXECUTE FUNCTION public.assinaturas_antes();

CREATE OR REPLACE FUNCTION public.assinaturas_espelhar_plano() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM set_config('barbrix.sistema', '1', true);
  UPDATE public.barbearias SET plano = public.plano_vigente(NEW.barbearia_id)
  WHERE id = NEW.barbearia_id AND plano IS DISTINCT FROM public.plano_vigente(NEW.barbearia_id);
  PERFORM set_config('barbrix.sistema', '', true);
  RETURN NEW;
END; $$;
CREATE TRIGGER assinaturas_espelhar AFTER INSERT OR UPDATE ON public.assinaturas FOR EACH ROW EXECUTE FUNCTION public.assinaturas_espelhar_plano();

-- Barbearia nova começa em teste
CREATE OR REPLACE FUNCTION public.barbearia_nova_trial() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.assinaturas (barbearia_id, plano, status, trial_ends_at)
  VALUES (NEW.id, 'trial', 'trialing', now() + make_interval(days => coalesce((SELECT dias_trial FROM public.planos_limites WHERE plano = 'trial'), 7)))
  ON CONFLICT (barbearia_id) DO NOTHING;
  RETURN NEW;
END; $$;
CREATE TRIGGER barbearias_nova_trial AFTER INSERT ON public.barbearias FOR EACH ROW EXECUTE FUNCTION public.barbearia_nova_trial();

INSERT INTO public.assinaturas (barbearia_id, plano, status, trial_ends_at)
SELECT id, 'trial', 'trialing', now() + interval '7 days' FROM public.barbearias
ON CONFLICT (barbearia_id) DO NOTHING;

-- Modo leitura e regras de plano para o painel
CREATE OR REPLACE FUNCTION public.exigir_assinatura_ativa() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r jsonb; v_id uuid;
BEGIN
  IF coalesce(auth.role(), '') <> 'authenticated' OR coalesce(current_setting('barbrix.sistema', true), '') = '1' THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  IF TG_TABLE_NAME = 'barbearias' THEN
    IF TG_OP <> 'UPDATE' THEN RETURN COALESCE(NEW, OLD); END IF;
    IF NEW.plano IS DISTINCT FROM OLD.plano THEN
      RAISE EXCEPTION 'O plano só muda pela assinatura.' USING ERRCODE = 'P0001';
    END IF;
    v_id := NEW.id;
  ELSE
    r := to_jsonb(CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END);
    v_id := (r->>'barbearia_id')::uuid;
  END IF;
  IF public.acesso_barbearia(v_id) = 'leitura' THEN
    RAISE EXCEPTION 'Assinatura inativa: o painel está em modo leitura. Regularize em Assinatura.' USING ERRCODE = 'P0001';
  END IF;
  RETURN COALESCE(NEW, OLD);
END; $$;
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['barbearias','barbeiros','servicos','produtos','clientes','horarios','bloqueios','barbeiro_horarios','folgas','barbeiro_servicos','agendamentos'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.exigir_assinatura_ativa()', t || '_exigir_assinatura', t);
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.limitar_barbeiros() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_max int; v_qtd int;
BEGIN
  IF NOT NEW.ativo OR (TG_OP = 'UPDATE' AND OLD.ativo AND OLD.barbearia_id = NEW.barbearia_id) THEN RETURN NEW; END IF;
  PERFORM 1 FROM public.barbearias WHERE id = NEW.barbearia_id FOR UPDATE;
  v_max := (public.limites_barbearia(NEW.barbearia_id)).max_barbeiros;
  IF v_max IS NULL THEN RETURN NEW; END IF;
  SELECT count(*) INTO v_qtd FROM public.barbeiros WHERE barbearia_id = NEW.barbearia_id AND ativo AND id <> NEW.id;
  IF v_qtd >= v_max THEN
    RAISE EXCEPTION 'Seu plano permite até % barbeiros ativos. Faça upgrade para o Pro.', v_max USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER barbeiros_limite BEFORE INSERT OR UPDATE OF ativo, barbearia_id ON public.barbeiros FOR EACH ROW EXECUTE FUNCTION public.limitar_barbeiros();

CREATE OR REPLACE FUNCTION public.limitar_comissao() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF coalesce(NEW.comissao_barbeiro, 0) > 0
     AND (TG_OP = 'INSERT' OR NEW.comissao_barbeiro IS DISTINCT FROM OLD.comissao_barbeiro)
     AND NOT (public.limites_barbearia(NEW.barbearia_id)).comissao_automatica THEN
    RAISE EXCEPTION 'Comissão automática por produto é um recurso do plano Pro.' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER produtos_limite_comissao BEFORE INSERT OR UPDATE OF comissao_barbeiro ON public.produtos FOR EACH ROW EXECUTE FUNCTION public.limitar_comissao();

CREATE OR REPLACE FUNCTION public.limitar_unidades() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.owner_id IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.barbearias WHERE owner_id = NEW.owner_id)
     AND NOT EXISTS (SELECT 1 FROM public.barbearias b WHERE b.owner_id = NEW.owner_id
                     AND (public.limites_barbearia(b.id)).multi_unidades AND public.acesso_barbearia(b.id) <> 'leitura') THEN
    RAISE EXCEPTION 'Multi-unidades é um recurso do plano Pro.' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER barbearias_limite_unidades BEFORE INSERT ON public.barbearias FOR EACH ROW EXECUTE FUNCTION public.limitar_unidades();

-- Agendar exige barbearia disponível
CREATE OR REPLACE FUNCTION public._criar_agendamento(_barbearia_id uuid, _barbeiro_id uuid, _servico_id uuid, _produto_id uuid,
  _data_hora text, _cliente text, _whatsapp text, _encaixe boolean, _status text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_fuso text; v_ini timestamptz; v_dur int; v_preco numeric; v_prod numeric := 0; v_barb uuid; v_id uuid; v_total numeric;
  v_indisp jsonb := jsonb_build_object('ok', false, 'codigo', 'horario_indisponivel', 'erro', 'Este horário não está mais disponível. Escolha outro.');
BEGIN
  IF _data_hora !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$' THEN RETURN jsonb_build_object('ok', false, 'codigo', 'invalido', 'erro', 'Data ou horário inválido.'); END IF;
  SELECT fuso INTO v_fuso FROM public.barbearias WHERE id = _barbearia_id;
  IF v_fuso IS NULL THEN RETURN jsonb_build_object('ok', false, 'codigo', 'invalido', 'erro', 'Barbearia não encontrada.'); END IF;
  IF public.acesso_barbearia(_barbearia_id) = 'leitura' THEN
    RETURN jsonb_build_object('ok', false, 'codigo', 'indisponivel', 'erro', 'Agendamento online indisponível no momento.');
  END IF;
  BEGIN v_ini := (_data_hora::timestamp) AT TIME ZONE v_fuso;
  EXCEPTION WHEN others THEN RETURN jsonb_build_object('ok', false, 'codigo', 'invalido', 'erro', 'Data ou horário inválido.'); END;
  SELECT duracao + margem_min INTO v_dur FROM public.servicos WHERE id = _servico_id AND barbearia_id = _barbearia_id;
  IF v_dur IS NULL THEN RETURN jsonb_build_object('ok', false, 'codigo', 'invalido', 'erro', 'Serviço inválido.'); END IF;
  IF _produto_id IS NOT NULL THEN
    SELECT greatest(0, preco - 10) INTO v_prod FROM public.produtos WHERE id = _produto_id AND barbearia_id = _barbearia_id;
    IF v_prod IS NULL THEN RETURN jsonb_build_object('ok', false, 'codigo', 'invalido', 'erro', 'Produto inválido.'); END IF;
  END IF;
  IF _barbeiro_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.barbeiros WHERE id = _barbeiro_id AND barbearia_id = _barbearia_id) THEN
    RETURN jsonb_build_object('ok', false, 'codigo', 'invalido', 'erro', 'Barbeiro inválido.');
  END IF;
  IF _encaixe THEN
    IF _barbeiro_id IS NULL THEN RETURN jsonb_build_object('ok', false, 'codigo', 'invalido', 'erro', 'Escolha o barbeiro para o encaixe.'); END IF;
    v_barb := _barbeiro_id;
  ELSE
    SELECT l.barbeiro_id INTO v_barb FROM public._horarios_livres(_barbearia_id, _servico_id, _barbeiro_id, (_data_hora::timestamp)::date) l
    WHERE l.inicio = v_ini LIMIT 1;
    IF v_barb IS NULL THEN RETURN v_indisp; END IF;
  END IF;
  SELECT COALESCE(bs.preco, s.preco) INTO v_preco FROM public.servicos s
    LEFT JOIN public.barbeiro_servicos bs ON bs.servico_id = s.id AND bs.barbeiro_id = v_barb
  WHERE s.id = _servico_id;
  v_total := v_preco + v_prod;
  BEGIN
    INSERT INTO public.agendamentos (barbearia_id, cliente, cliente_whatsapp, barbeiro_id, servico_id, produto_id,
      data_hora, inicio, fim, status, total, lido, encaixe)
    VALUES (_barbearia_id, _cliente, _whatsapp, v_barb, _servico_id, _produto_id,
      _data_hora, v_ini, v_ini + make_interval(mins => v_dur), _status, v_total, false, _encaixe)
    RETURNING id INTO v_id;
  EXCEPTION WHEN exclusion_violation OR unique_violation THEN RETURN v_indisp;
  END;
  RETURN jsonb_build_object('ok', true, 'id', v_id, 'barbearia_id', _barbearia_id, 'barbeiro_id', v_barb, 'total', v_total, 'inicio', v_ini);
END; $$;

CREATE OR REPLACE FUNCTION public.catalogo_publico(_slug text)
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
  SELECT jsonb_build_object(
    'barbearia', jsonb_build_object('id', b.id, 'nome', b.nome, 'slug', b.slug, 'logo', b.logo,
       'banner', b.banner, 'cor_destaque', b.cor_destaque, 'endereco', b.endereco,
       'whatsapp', b.whatsapp, 'plano', b.plano, 'fuso', b.fuso, 'passo_grade', b.passo_grade,
       'antecedencia_min', b.antecedencia_min, 'antecedencia_max_dias', b.antecedencia_max_dias,
       'prazo_cancelamento_min', b.prazo_cancelamento_min,
       'disponivel', public.acesso_barbearia(b.id) <> 'leitura'),
    'barbeiros', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', x.id, 'barbearia_id', x.barbearia_id,
       'nome', x.nome, 'foto', x.foto, 'especialidades', x.especialidades, 'avaliacao', x.avaliacao,
       'horarios', x.horarios, 'portfolio', x.portfolio) ORDER BY x.created_at)
       FROM public.barbeiros x WHERE x.barbearia_id = b.id AND x.ativo), '[]'),
    'servicos', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', x.id, 'barbearia_id', x.barbearia_id,
       'nome', x.nome, 'categoria', x.categoria, 'duracao', x.duracao, 'margem_min', x.margem_min, 'preco', x.preco) ORDER BY x.created_at)
       FROM public.servicos x WHERE x.barbearia_id = b.id), '[]'),
    'barbeiro_servicos', COALESCE((SELECT jsonb_agg(jsonb_build_object('barbeiro_id', x.barbeiro_id, 'servico_id', x.servico_id, 'preco', x.preco))
       FROM public.barbeiro_servicos x WHERE x.barbearia_id = b.id), '[]'),
    'produtos', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', x.id, 'barbearia_id', x.barbearia_id,
       'nome', x.nome, 'foto', x.foto, 'descricao', x.descricao, 'preco', x.preco, 'estoque', x.estoque,
       'comissao_barbeiro', 0, 'servicos_relacionados', x.servicos_relacionados) ORDER BY x.created_at)
       FROM public.produtos x WHERE x.barbearia_id = b.id), '[]'),
    'horarios', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', x.id, 'barbearia_id', x.barbearia_id,
       'dia_semana', x.dia_semana, 'inicio', x.inicio, 'fim', x.fim, 'intervalo', x.intervalo, 'ativo', x.ativo))
       FROM public.horarios x WHERE x.barbearia_id = b.id), '[]'),
    'bloqueios', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', x.id, 'barbearia_id', x.barbearia_id,
       'data', x.data, 'hora', x.hora, 'motivo', ''))
       FROM public.bloqueios x WHERE x.barbearia_id = b.id
         AND x.data >= to_char((now() AT TIME ZONE b.fuso)::date, 'YYYY-MM-DD')), '[]')
  )
  FROM public.barbearias b WHERE b.slug = _slug;
$function$;

REVOKE ALL ON FUNCTION public.acesso_barbearia(uuid), public.plano_vigente(uuid), public.limites_barbearia(uuid),
  public.recurso_liberado(uuid, text), public.situacao_assinatura(uuid), public.assinaturas_antes(),
  public.assinaturas_espelhar_plano(), public.barbearia_nova_trial(), public.exigir_assinatura_ativa(),
  public.limitar_barbeiros(), public.limitar_comissao(), public.limitar_unidades() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.acesso_barbearia(uuid), public.plano_vigente(uuid), public.limites_barbearia(uuid),
  public.recurso_liberado(uuid, text), public.situacao_assinatura(uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public._criar_agendamento(uuid, uuid, uuid, uuid, text, text, text, boolean, text) FROM PUBLIC, anon, authenticated;