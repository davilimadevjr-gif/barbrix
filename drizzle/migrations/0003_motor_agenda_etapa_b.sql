-- Vínculos automáticos (sem horários fantasmas)
CREATE OR REPLACE FUNCTION public.servico_novo_vincular()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  INSERT INTO public.barbeiro_servicos (barbearia_id, barbeiro_id, servico_id)
  SELECT NEW.barbearia_id, x.id, NEW.id FROM public.barbeiros x WHERE x.barbearia_id = NEW.barbearia_id
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END; $$;
CREATE TRIGGER servicos_vincular_barbeiros AFTER INSERT ON public.servicos FOR EACH ROW EXECUTE FUNCTION public.servico_novo_vincular();

CREATE OR REPLACE FUNCTION public.barbeiro_novo_configurar()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  INSERT INTO public.barbeiro_horarios (barbearia_id, barbeiro_id, dia_semana, inicio, fim)
  SELECT NEW.barbearia_id, NEW.id, h.dia_semana, h.inicio::time, h.fim::time FROM public.horarios h
  WHERE h.barbearia_id = NEW.barbearia_id AND h.ativo AND h.inicio ~ '^\d{2}:\d{2}$' AND h.fim ~ '^\d{2}:\d{2}$' AND h.fim::time > h.inicio::time;
  INSERT INTO public.barbeiro_servicos (barbearia_id, barbeiro_id, servico_id)
  SELECT NEW.barbearia_id, NEW.id, s.id FROM public.servicos s WHERE s.barbearia_id = NEW.barbearia_id
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END; $$;
CREATE TRIGGER barbeiros_configurar_novo AFTER INSERT ON public.barbeiros FOR EACH ROW EXECUTE FUNCTION public.barbeiro_novo_configurar();

-- Painel: status
CREATE OR REPLACE FUNCTION public.painel_atualizar_status(_id uuid, _status text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF _status NOT IN ('pendente', 'confirmado', 'concluido', 'cancelado') THEN
    RETURN jsonb_build_object('ok', false, 'codigo', 'invalido', 'erro', 'Status inválido.');
  END IF;
  BEGIN
    UPDATE public.agendamentos a SET status = _status WHERE a.id = _id AND public.owns_barbearia(a.barbearia_id);
    IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'codigo', 'sem_acesso', 'erro', 'Sem acesso a este agendamento.'); END IF;
  EXCEPTION WHEN exclusion_violation OR unique_violation THEN
    RETURN jsonb_build_object('ok', false, 'codigo', 'horario_indisponivel', 'erro', 'Este horário já foi ocupado por outro agendamento.');
  END;
  RETURN jsonb_build_object('ok', true, 'id', _id);
END; $$;

CREATE OR REPLACE FUNCTION public.painel_marcar_lidos(_ids uuid[])
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE n int;
BEGIN
  UPDATE public.agendamentos a SET lido = true WHERE a.id = ANY(_ids) AND public.owns_barbearia(a.barbearia_id);
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END; $$;

-- Painel: grade do dia (expediente por barbeiro, passo da grade, livre/ocupado)
CREATE OR REPLACE FUNCTION public.painel_grade_dia(_barbearia_id uuid, _data date, _barbeiro_id uuid DEFAULT NULL)
RETURNS TABLE(horario text, inicio timestamptz, barbeiro_id uuid, livre boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT public.owns_barbearia(_barbearia_id) THEN RAISE EXCEPTION 'Sem acesso a esta barbearia.'; END IF;
  RETURN QUERY
  WITH b AS (SELECT id, fuso, passo_grade FROM public.barbearias WHERE id = _barbearia_id),
  g AS (
    SELECT x.id AS bid, t AS ts, (t AT TIME ZONE b.fuso) AS ini, (t AT TIME ZONE b.fuso) + make_interval(mins => b.passo_grade) AS fim
    FROM b JOIN public.barbeiros x ON x.barbearia_id = b.id AND (_barbeiro_id IS NULL OR x.id = _barbeiro_id)
    JOIN public.barbeiro_horarios h ON h.barbeiro_id = x.id AND h.dia_semana = extract(dow FROM _data)::int
    CROSS JOIN LATERAL generate_series(_data + h.inicio, _data + h.fim - make_interval(mins => b.passo_grade), make_interval(mins => b.passo_grade)) t
  )
  SELECT to_char(g.ts, 'HH24:MI'), g.ini, g.bid,
    NOT EXISTS (SELECT 1 FROM public.agendamentos a WHERE a.barbearia_id = _barbearia_id AND a.status IN ('pendente','confirmado','concluido')
        AND (a.barbeiro_id = g.bid OR a.barbeiro_id IS NULL) AND tstzrange(a.inicio, a.fim, '[)') && tstzrange(g.ini, g.fim, '[)'))
    AND NOT EXISTS (SELECT 1 FROM public.folgas f WHERE f.barbearia_id = _barbearia_id AND (f.barbeiro_id IS NULL OR f.barbeiro_id = g.bid)
        AND tstzrange(f.inicio, f.fim, '[)') && tstzrange(g.ini, g.fim, '[)'))
    AND NOT EXISTS (SELECT 1 FROM public.bloqueios bl, b WHERE bl.barbearia_id = _barbearia_id AND bl.data = to_char(_data, 'YYYY-MM-DD')
        AND (bl.hora IS NULL OR bl.hora = to_char(g.ts, 'HH24:MI')))
  FROM g ORDER BY g.ini;
END; $$;

-- Link do cliente: detalhes pelo token
CREATE OR REPLACE FUNCTION public.detalhes_agendamento(_token text, _segredo text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_id uuid; r jsonb; v_pode jsonb;
BEGIN
  v_id := public._verificar_token(_token, _segredo);
  IF v_id IS NULL THEN RETURN jsonb_build_object('ok', false, 'codigo', 'link_invalido', 'erro', 'Este link expirou ou não é válido.'); END IF;
  v_pode := public._cliente_pode_alterar(v_id, _token, NULL, _segredo);
  SELECT jsonb_build_object('ok', true, 'id', a.id, 'status', a.status, 'inicio', a.inicio,
      'data_hora', to_char(a.inicio AT TIME ZONE b.fuso, 'YYYY-MM-DD"T"HH24:MI'), 'cliente', a.cliente, 'total', a.total,
      'servico', jsonb_build_object('id', s.id, 'nome', s.nome, 'duracao', s.duracao),
      'barbeiro', jsonb_build_object('id', x.id, 'nome', x.nome),
      'barbearia', jsonb_build_object('nome', b.nome, 'slug', b.slug, 'whatsapp', b.whatsapp, 'fuso', b.fuso,
         'cor_destaque', b.cor_destaque, 'prazo_cancelamento_min', b.prazo_cancelamento_min, 'antecedencia_max_dias', b.antecedencia_max_dias),
      'pode_alterar', (v_pode->>'ok')::boolean, 'motivo', v_pode->>'erro')
  INTO r
  FROM public.agendamentos a JOIN public.barbearias b ON b.id = a.barbearia_id
  LEFT JOIN public.servicos s ON s.id = a.servico_id LEFT JOIN public.barbeiros x ON x.id = a.barbeiro_id
  WHERE a.id = v_id;
  RETURN r;
END; $$;

-- Catálogo público: + vínculos barbeiro x serviço e regras de prazo
CREATE OR REPLACE FUNCTION public.catalogo_publico(_slug text)
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
  SELECT jsonb_build_object(
    'barbearia', jsonb_build_object('id', b.id, 'nome', b.nome, 'slug', b.slug, 'logo', b.logo,
       'banner', b.banner, 'cor_destaque', b.cor_destaque, 'endereco', b.endereco,
       'whatsapp', b.whatsapp, 'plano', b.plano, 'fuso', b.fuso, 'passo_grade', b.passo_grade,
       'antecedencia_min', b.antecedencia_min, 'antecedencia_max_dias', b.antecedencia_max_dias,
       'prazo_cancelamento_min', b.prazo_cancelamento_min),
    'barbeiros', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', x.id, 'barbearia_id', x.barbearia_id,
       'nome', x.nome, 'foto', x.foto, 'especialidades', x.especialidades, 'avaliacao', x.avaliacao,
       'horarios', x.horarios, 'portfolio', x.portfolio) ORDER BY x.created_at)
       FROM public.barbeiros x WHERE x.barbearia_id = b.id), '[]'),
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

-- Escrita direta em agendamentos sai do painel: só pelas funções
REVOKE INSERT, UPDATE, DELETE ON public.agendamentos FROM authenticated, anon;

REVOKE ALL ON FUNCTION public.servico_novo_vincular(), public.barbeiro_novo_configurar(),
  public.painel_atualizar_status(uuid, text), public.painel_marcar_lidos(uuid[]),
  public.painel_grade_dia(uuid, date, uuid), public.detalhes_agendamento(text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.painel_atualizar_status(uuid, text), public.painel_marcar_lidos(uuid[]),
  public.painel_grade_dia(uuid, date, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.detalhes_agendamento(text, text) TO service_role;