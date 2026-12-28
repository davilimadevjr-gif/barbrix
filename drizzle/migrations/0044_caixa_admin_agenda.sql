-- Fase 6: caixa, telas do superadmin e agenda externa.

-- ---------- Momento do pagamento ----------
-- Sem isso não dá para saber em qual caixa o dinheiro entrou. Registros antigos ficam sem data.
ALTER TABLE public.agendamentos ADD COLUMN pago_em timestamptz;
ALTER TABLE public.pedidos ADD COLUMN pago_em timestamptz;
CREATE INDEX agendamentos_pago_idx ON public.agendamentos (barbearia_id, pago_em) WHERE pago_em IS NOT NULL;
CREATE INDEX pedidos_pago_idx ON public.pedidos (barbearia_id, pago_em) WHERE pago_em IS NOT NULL;

CREATE FUNCTION public._marcar_pagamento() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v_pago boolean;
BEGIN
  v_pago := NEW.forma_pagamento IS NOT NULL AND CASE TG_TABLE_NAME WHEN 'agendamentos' THEN NEW.status = 'concluido' ELSE NEW.status IN ('pago', 'entregue') END;
  -- Quem já estava pago mantém a data; corrigir a forma não muda o dia do pagamento.
  NEW.pago_em := CASE WHEN NOT v_pago THEN NULL WHEN TG_OP = 'INSERT' THEN now() ELSE coalesce(OLD.pago_em,
    CASE WHEN OLD.forma_pagamento IS NULL OR OLD.status IS DISTINCT FROM NEW.status THEN now() END) END;
  RETURN NEW;
END $$;
CREATE TRIGGER agendamentos_pago BEFORE INSERT OR UPDATE OF status, forma_pagamento ON public.agendamentos FOR EACH ROW EXECUTE FUNCTION public._marcar_pagamento();
CREATE TRIGGER pedidos_pago BEFORE INSERT OR UPDATE OF status, forma_pagamento ON public.pedidos FOR EACH ROW EXECUTE FUNCTION public._marcar_pagamento();

-- ---------- Caixa ----------
CREATE TABLE public.caixa_sessoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  aberto_em timestamptz NOT NULL DEFAULT now(),
  valor_inicial numeric(10,2) NOT NULL CHECK (valor_inicial >= 0),
  fechado_em timestamptz,
  valor_contado numeric(10,2),
  observacao text NOT NULL DEFAULT '',
  resumo jsonb                                        -- fotografia do fechamento
);
CREATE UNIQUE INDEX caixa_um_aberto ON public.caixa_sessoes (barbearia_id) WHERE fechado_em IS NULL;
CREATE TABLE public.caixa_movimentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sessao_id uuid NOT NULL REFERENCES public.caixa_sessoes(id) ON DELETE CASCADE,
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  tipo text NOT NULL CHECK (tipo IN ('suprimento', 'sangria')),
  valor numeric(10,2) NOT NULL CHECK (valor > 0),
  motivo text NOT NULL CHECK (char_length(btrim(motivo)) BETWEEN 2 AND 120),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE FUNCTION public._caixa_resumo(_sessao uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH s AS (SELECT *, coalesce(fechado_em, 'infinity'::timestamptz) AS ate FROM public.caixa_sessoes WHERE id = _sessao),
  entradas AS (
    SELECT 'atendimentos' AS origem, a.forma_pagamento AS forma, a.total AS valor FROM public.agendamentos a, s
      WHERE a.barbearia_id = s.barbearia_id AND a.pago_em >= s.aberto_em AND a.pago_em < s.ate
    UNION ALL SELECT 'loja', p.forma_pagamento, p.total FROM public.pedidos p, s
      WHERE p.barbearia_id = s.barbearia_id AND p.pago_em >= s.aberto_em AND p.pago_em < s.ate
    UNION ALL SELECT 'clube', v.forma_pagamento, v.preco FROM public.clube_vendas v, s
      WHERE v.barbearia_id = s.barbearia_id AND v.status = 'ativo' AND v.forma_pagamento IS NOT NULL AND v.created_at >= s.aberto_em AND v.created_at < s.ate
    UNION ALL SELECT 'cartoes', c.forma_pagamento, c.valor FROM public.cartoes_presente c, s
      WHERE c.barbearia_id = s.barbearia_id AND c.status = 'ativo' AND c.forma_pagamento IS NOT NULL AND c.created_at >= s.aberto_em AND c.created_at < s.ate
  ), m AS (
    SELECT coalesce(sum(valor) FILTER (WHERE tipo = 'suprimento'), 0) AS sup, coalesce(sum(valor) FILTER (WHERE tipo = 'sangria'), 0) AS san
    FROM public.caixa_movimentos WHERE sessao_id = _sessao
  )
  SELECT jsonb_build_object(
    'por_forma', coalesce((SELECT jsonb_object_agg(forma, v) FROM (SELECT forma, sum(valor) v FROM entradas GROUP BY forma) f), '{}'),
    'por_origem', coalesce((SELECT jsonb_object_agg(origem, v) FROM (SELECT origem, sum(valor) v FROM entradas GROUP BY origem) o), '{}'),
    'total', coalesce((SELECT sum(valor) FROM entradas), 0),
    'suprimentos', m.sup, 'sangrias', m.san,
    'dinheiro_esperado', s.valor_inicial + coalesce((SELECT sum(valor) FROM entradas WHERE forma = 'dinheiro'), 0) + m.sup - m.san)
  FROM s, m;
$$;

CREATE FUNCTION public._caixa_pode(_loja uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN NOT coalesce(public.owns_barbearia(_loja), false) THEN 'Só o dono acessa o caixa.'
    WHEN public.acesso_barbearia(_loja) = 'leitura' THEN 'Ative a assinatura para movimentar o caixa.' END;
$$;

CREATE FUNCTION public.caixa_abrir(_barbearia_id uuid, _valor numeric) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_erro text := public._caixa_pode(_barbearia_id);
BEGIN
  IF v_erro IS NOT NULL THEN RETURN jsonb_build_object('ok', false, 'erro', v_erro); END IF;
  IF _valor IS NULL OR _valor < 0 OR _valor > 1000000 THEN RETURN jsonb_build_object('ok', false, 'erro', 'Valor inválido.'); END IF;
  INSERT INTO public.caixa_sessoes (barbearia_id, valor_inicial) VALUES (_barbearia_id, _valor);
  RETURN jsonb_build_object('ok', true);
EXCEPTION WHEN unique_violation THEN RETURN jsonb_build_object('ok', false, 'erro', 'O caixa já está aberto.');
END $$;

CREATE FUNCTION public.caixa_movimentar(_barbearia_id uuid, _tipo text, _valor numeric, _motivo text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_erro text := public._caixa_pode(_barbearia_id); v_sessao uuid;
BEGIN
  IF v_erro IS NOT NULL THEN RETURN jsonb_build_object('ok', false, 'erro', v_erro); END IF;
  IF _tipo NOT IN ('suprimento', 'sangria') OR _valor IS NULL OR _valor <= 0 OR _valor > 1000000 OR char_length(btrim(coalesce(_motivo, ''))) NOT BETWEEN 2 AND 120 THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'Informe o valor e o motivo.');
  END IF;
  SELECT id INTO v_sessao FROM public.caixa_sessoes WHERE barbearia_id = _barbearia_id AND fechado_em IS NULL FOR UPDATE;
  IF v_sessao IS NULL THEN RETURN jsonb_build_object('ok', false, 'erro', 'Abra o caixa primeiro.'); END IF;
  IF _tipo = 'sangria' AND _valor > (public._caixa_resumo(v_sessao)->>'dinheiro_esperado')::numeric THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'A retirada é maior que o dinheiro no caixa.');
  END IF;
  INSERT INTO public.caixa_movimentos (sessao_id, barbearia_id, tipo, valor, motivo) VALUES (v_sessao, _barbearia_id, _tipo, _valor, btrim(_motivo));
  RETURN jsonb_build_object('ok', true);
END $$;

CREATE FUNCTION public.caixa_fechar(_barbearia_id uuid, _contado numeric, _observacao text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_erro text := public._caixa_pode(_barbearia_id); v_sessao uuid; r jsonb;
BEGIN
  IF v_erro IS NOT NULL THEN RETURN jsonb_build_object('ok', false, 'erro', v_erro); END IF;
  IF _contado IS NULL OR _contado < 0 OR _contado > 10000000 THEN RETURN jsonb_build_object('ok', false, 'erro', 'Informe o dinheiro contado.'); END IF;
  SELECT id INTO v_sessao FROM public.caixa_sessoes WHERE barbearia_id = _barbearia_id AND fechado_em IS NULL FOR UPDATE;
  IF v_sessao IS NULL THEN RETURN jsonb_build_object('ok', false, 'erro', 'O caixa não está aberto.'); END IF;
  -- clock_timestamp: um pagamento na mesma transação ainda entra neste caixa.
  UPDATE public.caixa_sessoes SET fechado_em = clock_timestamp(), valor_contado = _contado, observacao = left(btrim(coalesce(_observacao, '')), 300) WHERE id = v_sessao;
  r := public._caixa_resumo(v_sessao);
  r := r || jsonb_build_object('diferenca', _contado - (r->>'dinheiro_esperado')::numeric);
  UPDATE public.caixa_sessoes SET resumo = r WHERE id = v_sessao;
  RETURN jsonb_build_object('ok', true, 'diferenca', r->'diferenca');
END $$;

CREATE FUNCTION public.caixa_situacao(_barbearia_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT coalesce(public.owns_barbearia(_barbearia_id), false) THEN RETURN NULL; END IF;
  RETURN jsonb_build_object(
    'aberto', (SELECT jsonb_build_object('aberto_em', s.aberto_em, 'valor_inicial', s.valor_inicial, 'resumo', public._caixa_resumo(s.id),
        'movimentos', coalesce((SELECT jsonb_agg(m ORDER BY m.created_at DESC) FROM public.caixa_movimentos m WHERE m.sessao_id = s.id), '[]'))
      FROM public.caixa_sessoes s WHERE s.barbearia_id = _barbearia_id AND s.fechado_em IS NULL),
    'historico', coalesce((SELECT jsonb_agg(t ORDER BY t.fechado_em DESC) FROM (
        SELECT id, aberto_em, fechado_em, valor_inicial, valor_contado, observacao, resumo FROM public.caixa_sessoes
        WHERE barbearia_id = _barbearia_id AND fechado_em IS NOT NULL ORDER BY fechado_em DESC LIMIT 30) t), '[]'));
END $$;

-- ---------- Agenda externa (Google, Apple, Outlook) ----------
CREATE TABLE public.agenda_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  barbeiro_id uuid REFERENCES public.barbeiros(id) ON DELETE CASCADE,   -- vazio = todos
  token_hash text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX agenda_links_um ON public.agenda_links (barbearia_id, coalesce(barbeiro_id, '00000000-0000-0000-0000-000000000000'::uuid));

-- Gerar de novo desliga o link anterior. Só o hash é guardado.
CREATE FUNCTION public.agenda_link_criar(_barbearia_id uuid, _barbeiro_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v text := encode(extensions.gen_random_bytes(24), 'hex');
BEGIN
  IF NOT coalesce(public.owns_barbearia(_barbearia_id), false) OR (_barbeiro_id IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.barbeiros WHERE id = _barbeiro_id AND barbearia_id = _barbearia_id)) THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'Sem acesso.');
  END IF;
  DELETE FROM public.agenda_links WHERE barbearia_id = _barbearia_id AND barbeiro_id IS NOT DISTINCT FROM _barbeiro_id;
  INSERT INTO public.agenda_links (barbearia_id, barbeiro_id, token_hash) VALUES (_barbearia_id, _barbeiro_id, encode(sha256(convert_to(v, 'UTF8')), 'hex'));
  RETURN jsonb_build_object('ok', true, 'token', v);
END $$;

CREATE FUNCTION public.agenda_link_remover(_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  DELETE FROM public.agenda_links WHERE id = _id AND public.owns_barbearia(barbearia_id);
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'erro', 'Link não encontrado.'); END IF;
  RETURN jsonb_build_object('ok', true);
END $$;

CREATE FUNCTION public.agenda_links_listar(_barbearia_id uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object('id', id, 'barbeiro_id', barbeiro_id, 'created_at', created_at) ORDER BY created_at), '[]')
  FROM public.agenda_links WHERE barbearia_id = _barbearia_id AND public.owns_barbearia(_barbearia_id);
$$;

-- Só o primeiro nome do cliente vai para a agenda de terceiros; telefone não vai.
CREATE FUNCTION public.agenda_link_eventos(_token text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('nome', b.nome, 'eventos', coalesce((SELECT jsonb_agg(e ORDER BY e.inicio) FROM (
      SELECT a.id, a.inicio, coalesce(a.fim, a.inicio + interval '30 minutes') AS fim, a.status,
        split_part(btrim(a.cliente), ' ', 1) AS cliente, coalesce(nullif(a.resumo, ''), s.nome) AS servico, p.nome AS profissional
      FROM public.agendamentos a
      LEFT JOIN public.servicos s ON s.id = a.servico_id
      LEFT JOIN public.barbeiros p ON p.id = a.barbeiro_id
      WHERE a.barbearia_id = l.barbearia_id AND (l.barbeiro_id IS NULL OR a.barbeiro_id = l.barbeiro_id)
        AND a.status IN ('pendente', 'confirmado', 'concluido') AND a.inicio > now() - interval '30 days' AND a.inicio < now() + interval '180 days'
      LIMIT 2000) e), '[]'))
  FROM public.agenda_links l JOIN public.barbearias b ON b.id = l.barbearia_id
  WHERE l.token_hash = encode(sha256(convert_to(coalesce(_token, ''), 'UTF8')), 'hex');
$$;

-- ---------- Superadmin ----------
-- Os preços continuam no código e no Stripe; aqui só os limites.
CREATE FUNCTION public.admin_planos() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public._exigir_admin(NULL, NULL);
  RETURN (SELECT jsonb_agg(p ORDER BY p.plano) FROM public.planos_limites p);
END $$;

CREATE FUNCTION public.admin_plano_salvar(_plano text, _max_barbeiros int, _ia_conversas int, _relatorios boolean, _comissao boolean, _multi boolean, _atendente boolean, _dias_trial int) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public._exigir_admin('editar_plano', _plano || ' barbeiros=' || coalesce(_max_barbeiros::text, 'sem limite') || ' ia=' || _ia_conversas);
  IF _ia_conversas IS NULL OR _ia_conversas NOT BETWEEN 0 AND 1000000 OR _max_barbeiros < 1 OR _dias_trial IS NULL OR _dias_trial NOT BETWEEN 0 AND 90 THEN
    RAISE EXCEPTION 'Confira os limites informados.' USING ERRCODE = 'P0001';
  END IF;
  UPDATE public.planos_limites SET max_barbeiros = _max_barbeiros, ia_conversas_mes = _ia_conversas, relatorios = _relatorios,
    comissao_automatica = _comissao, multi_unidades = _multi, atendente_ia = _atendente, dias_trial = _dias_trial, updated_at = now() WHERE plano = _plano;
  IF NOT FOUND THEN RAISE EXCEPTION 'Plano não encontrado.' USING ERRCODE = 'P0001'; END IF;
END $$;

CREATE FUNCTION public.admin_registros() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public._exigir_admin(NULL, NULL);
  RETURN coalesce((SELECT jsonb_agg(t ORDER BY t.id DESC) FROM (
    SELECT r.id, r.acao, r.alvo, r.created_at, u.email AS adm FROM public.admin_registro r
    LEFT JOIN auth.users u ON u.id = r.adm_id ORDER BY r.id DESC LIMIT 200) t), '[]');
END $$;

-- Métricas gerais e falhas dos últimos 7 dias. Não inclui erros do servidor web, que ficam no log do contêiner.
CREATE FUNCTION public.admin_metricas() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public._exigir_admin(NULL, NULL);
  RETURN jsonb_build_object(
    'estabelecimentos', (SELECT count(*) FROM public.barbearias),
    'novos_30', (SELECT count(*) FROM public.barbearias WHERE created_at > now() - interval '30 days'),
    'ativos_30', (SELECT count(DISTINCT barbearia_id) FROM public.agendamentos WHERE created_at > now() - interval '30 days'),
    'usuarios', (SELECT count(*) FROM auth.users),
    'agendamentos_30', (SELECT count(*) FROM public.agendamentos WHERE created_at > now() - interval '30 days'),
    'cancelados_30', (SELECT count(*) FROM public.agendamentos WHERE created_at > now() - interval '30 days' AND status = 'cancelado'),
    'assinaturas', coalesce((SELECT jsonb_object_agg(status, n) FROM (SELECT status, count(*) n FROM public.assinaturas GROUP BY status) s), '{}'),
    'falhas', coalesce((SELECT jsonb_agg(t ORDER BY t.ultima DESC NULLS LAST) FROM (
      SELECT b.nome AS estabelecimento, f.origem, count(*) AS quantidade, max(f.quando) AS ultima,
        (array_agg(f.erro ORDER BY f.quando DESC NULLS LAST))[1] AS erro
      FROM (
        SELECT barbearia_id, 'Atendente IA' AS origem, created_at AS quando, nome AS erro FROM public.ia_chamadas WHERE NOT ok AND created_at > now() - interval '7 days'
        UNION ALL SELECT barbearia_id, 'Lembrete', enviado_em, erro FROM public.lembretes WHERE status IN ('falhou', 'failed') AND enviado_em > now() - interval '7 days'
        UNION ALL SELECT barbearia_id, 'Automação', created_at, erro FROM public.automacao_envios WHERE status IN ('falhou', 'failed') AND created_at > now() - interval '7 days'
        UNION ALL SELECT barbearia_id, 'Disparo', enviado_em, NULL FROM public.campanha_envios WHERE status = 'falhou' AND enviado_em > now() - interval '7 days'
        UNION ALL SELECT barbearia_id, 'WhatsApp', NULL, ultimo_erro FROM public.whatsapp_config WHERE ativo AND ultimo_erro IS NOT NULL
      ) f JOIN public.barbearias b ON b.id = f.barbearia_id
      GROUP BY b.id, b.nome, f.origem LIMIT 100) t), '[]'));
END $$;

-- ---------- Permissões ----------
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['caixa_sessoes', 'caixa_movimentos', 'agenda_links'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
  END LOOP;
END $$;
REVOKE ALL ON FUNCTION public._marcar_pagamento(), public._caixa_resumo(uuid), public._caixa_pode(uuid), public.agenda_link_eventos(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.agenda_link_eventos(text) TO service_role;
REVOKE ALL ON FUNCTION public.caixa_abrir(uuid, numeric), public.caixa_movimentar(uuid, text, numeric, text), public.caixa_fechar(uuid, numeric, text),
  public.caixa_situacao(uuid), public.agenda_link_criar(uuid, uuid), public.agenda_link_remover(uuid), public.agenda_links_listar(uuid),
  public.admin_planos(), public.admin_plano_salvar(text, int, int, boolean, boolean, boolean, boolean, int), public.admin_registros(), public.admin_metricas() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.caixa_abrir(uuid, numeric), public.caixa_movimentar(uuid, text, numeric, text), public.caixa_fechar(uuid, numeric, text),
  public.caixa_situacao(uuid), public.agenda_link_criar(uuid, uuid), public.agenda_link_remover(uuid), public.agenda_links_listar(uuid),
  public.admin_planos(), public.admin_plano_salvar(text, int, int, boolean, boolean, boolean, boolean, int), public.admin_registros(), public.admin_metricas() TO authenticated;
