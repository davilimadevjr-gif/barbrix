-- Fase 2: categorias, variações, adicionais, combos e vários serviços por agendamento.

ALTER TABLE public.servicos
  ADD COLUMN descricao text NOT NULL DEFAULT '' CHECK (char_length(descricao) <= 600),
  ADD COLUMN ativo boolean NOT NULL DEFAULT true,
  ADD COLUMN online boolean NOT NULL DEFAULT true;
ALTER TABLE public.servicos ADD CONSTRAINT servicos_id_loja_key UNIQUE (id, barbearia_id);

CREATE TABLE public.servico_categorias (
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  nome text NOT NULL CHECK (char_length(btrim(nome)) BETWEEN 1 AND 60),
  ordem int NOT NULL DEFAULT 0,
  PRIMARY KEY (barbearia_id, nome)
);

-- As chaves compostas impedem ligar o serviço de um estabelecimento ao de outro.
CREATE TABLE public.servico_variacoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  servico_id uuid NOT NULL,
  nome text NOT NULL CHECK (char_length(btrim(nome)) BETWEEN 1 AND 60),
  duracao int NOT NULL CHECK (duracao BETWEEN 5 AND 600),
  preco numeric NOT NULL CHECK (preco >= 0),
  ordem int NOT NULL DEFAULT 0,
  FOREIGN KEY (servico_id, barbearia_id) REFERENCES public.servicos(id, barbearia_id) ON DELETE CASCADE
);
CREATE INDEX servico_variacoes_servico_idx ON public.servico_variacoes (servico_id);

CREATE TABLE public.adicionais (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  nome text NOT NULL CHECK (char_length(btrim(nome)) BETWEEN 1 AND 60),
  duracao int NOT NULL DEFAULT 0 CHECK (duracao BETWEEN 0 AND 240),
  preco numeric NOT NULL DEFAULT 0 CHECK (preco >= 0),
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, barbearia_id)
);
CREATE INDEX adicionais_loja_idx ON public.adicionais (barbearia_id);

CREATE TABLE public.servico_adicionais (
  barbearia_id uuid NOT NULL,
  servico_id uuid NOT NULL,
  adicional_id uuid NOT NULL,
  PRIMARY KEY (servico_id, adicional_id),
  FOREIGN KEY (servico_id, barbearia_id) REFERENCES public.servicos(id, barbearia_id) ON DELETE CASCADE,
  FOREIGN KEY (adicional_id, barbearia_id) REFERENCES public.adicionais(id, barbearia_id) ON DELETE CASCADE
);

-- Um combo é um serviço com preço e duração próprios; aqui fica o que ele inclui.
CREATE TABLE public.combo_itens (
  barbearia_id uuid NOT NULL,
  combo_id uuid NOT NULL,
  servico_id uuid NOT NULL,
  PRIMARY KEY (combo_id, servico_id),
  CHECK (combo_id <> servico_id),
  FOREIGN KEY (combo_id, barbearia_id) REFERENCES public.servicos(id, barbearia_id) ON DELETE CASCADE,
  FOREIGN KEY (servico_id, barbearia_id) REFERENCES public.servicos(id, barbearia_id) ON DELETE CASCADE
);

-- Cópia do que foi reservado: mudar o cadastro depois não altera agendamentos antigos.
CREATE TABLE public.agendamento_itens (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  agendamento_id uuid NOT NULL REFERENCES public.agendamentos(id) ON DELETE CASCADE,
  ordem int NOT NULL,
  tipo text NOT NULL CHECK (tipo IN ('servico', 'adicional')),
  servico_id uuid NOT NULL,
  variacao_id uuid,
  adicional_id uuid,
  nome text NOT NULL,
  duracao int NOT NULL,
  preco numeric NOT NULL
);
CREATE INDEX agendamento_itens_ag_idx ON public.agendamento_itens (agendamento_id);
CREATE INDEX agendamento_itens_loja_idx ON public.agendamento_itens (barbearia_id);
ALTER TABLE public.agendamentos ADD COLUMN resumo text NOT NULL DEFAULT '';

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['servico_categorias', 'servico_variacoes', 'adicionais', 'servico_adicionais', 'combo_itens'] LOOP
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY %I ON public.%I TO authenticated USING (public.owns_barbearia(barbearia_id)) WITH CHECK (public.owns_barbearia(barbearia_id))', t || '_dono', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.exigir_assinatura_ativa()', t || '_exigir_assinatura', t);
  END LOOP;
END $$;
REVOKE ALL ON public.agendamento_itens FROM anon, authenticated;
GRANT SELECT ON public.agendamento_itens TO authenticated;
GRANT ALL ON public.agendamento_itens TO service_role;
ALTER TABLE public.agendamento_itens ENABLE ROW LEVEL SECURITY;
CREATE POLICY agendamento_itens_ler ON public.agendamento_itens FOR SELECT TO authenticated USING (public.owns_barbearia(barbearia_id));

-- Grava as opções de um serviço de uma vez. SECURITY INVOKER: vale a RLS de quem chama.
CREATE FUNCTION public.salvar_opcoes_servico(_servico_id uuid, _variacoes jsonb, _adicionais uuid[], _inclui uuid[]) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE v_loja uuid; v jsonb; n int := 0; v_ids uuid[] := '{}'; v_id uuid;
BEGIN
  SELECT barbearia_id INTO v_loja FROM public.servicos WHERE id = _servico_id;
  IF v_loja IS NULL OR NOT public.owns_barbearia(v_loja) THEN RAISE EXCEPTION 'Sem acesso a este serviço.'; END IF;
  FOR v IN SELECT * FROM jsonb_array_elements(coalesce(_variacoes, '[]')) LOOP
    n := n + 1;
    v_id := coalesce(nullif(v->>'id', '')::uuid, gen_random_uuid());
    INSERT INTO public.servico_variacoes (id, barbearia_id, servico_id, nome, duracao, preco, ordem)
    VALUES (v_id, v_loja, _servico_id, btrim(v->>'nome'), (v->>'duracao')::int, (v->>'preco')::numeric, n)
    ON CONFLICT (id) DO UPDATE SET nome = excluded.nome, duracao = excluded.duracao, preco = excluded.preco, ordem = excluded.ordem
      WHERE servico_variacoes.servico_id = _servico_id;
    v_ids := v_ids || v_id;
  END LOOP;
  DELETE FROM public.servico_variacoes WHERE servico_id = _servico_id AND NOT (id = ANY (v_ids));
  DELETE FROM public.servico_adicionais WHERE servico_id = _servico_id;
  INSERT INTO public.servico_adicionais (barbearia_id, servico_id, adicional_id)
  SELECT v_loja, _servico_id, x FROM unnest(coalesce(_adicionais, '{}')) x;
  DELETE FROM public.combo_itens WHERE combo_id = _servico_id;
  INSERT INTO public.combo_itens (barbearia_id, combo_id, servico_id)
  SELECT v_loja, _servico_id, x FROM unnest(coalesce(_inclui, '{}')) x;
END; $$;
REVOKE ALL ON FUNCTION public.salvar_opcoes_servico(uuid, jsonb, uuid[], uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.salvar_opcoes_servico(uuid, jsonb, uuid[], uuid[]) TO authenticated, service_role;

-- Valida a lista pedida e calcula duração, preço e linhas. Duração = soma + a maior limpeza.
CREATE FUNCTION public._resolver_itens(_barbearia_id uuid, _barbeiro_id uuid, _itens jsonb, _online boolean) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  i jsonb; s public.servicos%ROWTYPE; v public.servico_variacoes%ROWTYPE; ad public.adicionais%ROWTYPE;
  v_ids uuid[] := '{}'; v_linhas jsonb := '[]'; v_dur int := 0; v_margem int := 0; v_preco numeric := 0;
  v_p numeric; v_d int; v_nome text; v_ad text;
  erro jsonb := jsonb_build_object('ok', false, 'codigo', 'invalido', 'erro', 'Serviço indisponível. Atualize a página e escolha de novo.');
BEGIN
  IF jsonb_typeof(_itens) IS DISTINCT FROM 'array' OR jsonb_array_length(_itens) NOT BETWEEN 1 AND 5 THEN RETURN erro; END IF;
  FOR i IN SELECT * FROM jsonb_array_elements(_itens) LOOP
    SELECT * INTO s FROM public.servicos WHERE id = (i->>'servico_id')::uuid AND barbearia_id = _barbearia_id;
    IF NOT FOUND OR NOT s.ativo OR (_online AND NOT s.online) OR s.id = ANY (v_ids) THEN RETURN erro; END IF;
    v_ids := v_ids || s.id;
    v_margem := greatest(v_margem, s.margem_min);
    IF nullif(i->>'variacao_id', '') IS NOT NULL THEN
      SELECT * INTO v FROM public.servico_variacoes WHERE id = (i->>'variacao_id')::uuid AND servico_id = s.id;
      IF NOT FOUND THEN RETURN erro; END IF;
      v_nome := s.nome || ' (' || v.nome || ')'; v_d := v.duracao; v_p := v.preco;
    ELSE
      v_nome := s.nome; v_d := s.duracao;
      v_p := coalesce((SELECT preco FROM public.barbeiro_servicos WHERE servico_id = s.id AND barbeiro_id = _barbeiro_id), s.preco);
    END IF;
    v_dur := v_dur + v_d; v_preco := v_preco + v_p;
    v_linhas := v_linhas || jsonb_build_object('tipo', 'servico', 'servico_id', s.id, 'variacao_id', nullif(i->>'variacao_id', ''),
      'nome', v_nome, 'duracao', v_d, 'preco', v_p);
    IF jsonb_array_length(coalesce(i->'adicionais', '[]')) > 10 THEN RETURN erro; END IF;
    FOR v_ad IN SELECT DISTINCT * FROM jsonb_array_elements_text(coalesce(i->'adicionais', '[]')) LOOP
      SELECT a.* INTO ad FROM public.adicionais a JOIN public.servico_adicionais sa ON sa.adicional_id = a.id
      WHERE a.id = v_ad::uuid AND sa.servico_id = s.id AND a.ativo;
      IF NOT FOUND THEN RETURN erro; END IF;
      v_dur := v_dur + ad.duracao; v_preco := v_preco + ad.preco;
      v_linhas := v_linhas || jsonb_build_object('tipo', 'adicional', 'servico_id', s.id, 'adicional_id', ad.id,
        'nome', ad.nome, 'duracao', ad.duracao, 'preco', ad.preco);
    END LOOP;
  END LOOP;
  RETURN jsonb_build_object('ok', true, 'servicos', to_jsonb(v_ids), 'duracao', v_dur + v_margem, 'preco', v_preco, 'linhas', v_linhas);
EXCEPTION WHEN invalid_text_representation OR invalid_parameter_value THEN RETURN erro;
END; $$;

-- Horários livres para quem faz todos os serviços pedidos, pela duração total.
CREATE FUNCTION public._horarios_vagos(_barbearia_id uuid, _servicos uuid[], _dur int, _barbeiro_id uuid, _data date, _ignorar uuid)
RETURNS TABLE(horario text, inicio timestamptz, barbeiro_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH b AS (SELECT id, fuso, passo_grade, antecedencia_min, antecedencia_max_dias FROM public.barbearias WHERE id = _barbearia_id),
  br AS (
    SELECT x.id, x.created_at FROM public.barbeiros x
    WHERE x.barbearia_id = _barbearia_id AND x.ativo AND (_barbeiro_id IS NULL OR x.id = _barbeiro_id)
      AND cardinality(_servicos) > 0
      AND NOT EXISTS (SELECT 1 FROM unnest(_servicos) sid WHERE NOT EXISTS
        (SELECT 1 FROM public.barbeiro_servicos bs WHERE bs.barbeiro_id = x.id AND bs.servico_id = sid))
  ),
  cand AS (
    SELECT br.id AS bid, br.created_at, t::time AS hl,
      (t AT TIME ZONE b.fuso) AS ini, (t AT TIME ZONE b.fuso) + make_interval(mins => _dur) AS fim
    FROM b CROSS JOIN br
    JOIN public.barbeiro_horarios h ON h.barbeiro_id = br.id AND h.dia_semana = extract(dow FROM _data)::int
    CROSS JOIN LATERAL generate_series(_data + h.inicio, _data + h.fim - make_interval(mins => _dur), make_interval(mins => b.passo_grade)) t
    WHERE _dur > 0
  )
  SELECT to_char(c.hl, 'HH24:MI'), c.ini, c.bid
  FROM cand c CROSS JOIN b
  WHERE c.ini >= now() + make_interval(mins => b.antecedencia_min)
    AND c.ini <= now() + make_interval(days => b.antecedencia_max_dias)
    AND NOT EXISTS (SELECT 1 FROM public.folgas f WHERE f.barbearia_id = b.id
        AND (f.barbeiro_id IS NULL OR f.barbeiro_id = c.bid)
        AND tstzrange(f.inicio, f.fim, '[)') && tstzrange(c.ini, c.fim, '[)'))
    AND NOT EXISTS (SELECT 1 FROM public.bloqueios bl WHERE bl.barbearia_id = b.id AND bl.data = to_char(_data, 'YYYY-MM-DD')
        AND (bl.hora IS NULL OR (bl.hora ~ '^\d{2}:\d{2}$' AND tstzrange((_data + bl.hora::time) AT TIME ZONE b.fuso,
             ((_data + bl.hora::time) AT TIME ZONE b.fuso) + make_interval(mins => b.passo_grade), '[)') && tstzrange(c.ini, c.fim, '[)'))))
    AND NOT EXISTS (SELECT 1 FROM public.agendamentos a WHERE a.barbearia_id = b.id
        AND a.status IN ('pendente', 'confirmado', 'concluido') AND a.inicio IS NOT NULL
        AND (a.barbeiro_id = c.bid OR a.barbeiro_id IS NULL)
        AND (_ignorar IS NULL OR a.id <> _ignorar)
        AND tstzrange(a.inicio, a.fim, '[)') && tstzrange(c.ini, c.fim, '[)'))
  ORDER BY c.ini, c.created_at;
$$;

-- Ao remarcar (_ignorar), valem os serviços e a duração já reservados.
CREATE OR REPLACE FUNCTION public._horarios_livres(_barbearia_id uuid, _servico_id uuid, _barbeiro_id uuid, _data date, _ignorar uuid DEFAULT NULL)
RETURNS TABLE(horario text, inicio timestamptz, barbeiro_id uuid)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
DECLARE v_servicos uuid[]; v_dur int;
BEGIN
  SELECT array_agg(i.servico_id), max(extract(epoch FROM (a.fim - a.inicio))::int / 60) INTO v_servicos, v_dur
  FROM public.agendamentos a JOIN public.agendamento_itens i ON i.agendamento_id = a.id AND i.tipo = 'servico'
  WHERE a.id = _ignorar AND a.barbearia_id = _barbearia_id;
  IF v_servicos IS NULL THEN
    SELECT ARRAY[id], duracao + margem_min INTO v_servicos, v_dur FROM public.servicos WHERE id = _servico_id AND barbearia_id = _barbearia_id;
  END IF;
  RETURN QUERY SELECT * FROM public._horarios_vagos(_barbearia_id, v_servicos, v_dur, _barbeiro_id, _data, _ignorar);
END; $$;

DROP FUNCTION public.buscar_horarios(uuid, uuid, uuid, date);
CREATE FUNCTION public.buscar_horarios(_barbearia_id uuid, _servico_id uuid, _barbeiro_id uuid, _data date, _itens jsonb DEFAULT NULL, _agendamento uuid DEFAULT NULL)
RETURNS TABLE(horario text, inicio timestamptz, barbeiros uuid[])
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
DECLARE r jsonb;
BEGIN
  IF NOT (public.owns_barbearia(_barbearia_id) OR coalesce(auth.role(), '') = 'service_role') THEN
    RAISE EXCEPTION 'Sem acesso a esta barbearia.';
  END IF;
  IF _itens IS NOT NULL THEN
    r := public._resolver_itens(_barbearia_id, NULL, _itens, false);
    IF NOT (r->>'ok')::boolean THEN RETURN; END IF;
    RETURN QUERY SELECT l.horario, l.inicio, array_agg(l.barbeiro_id) FROM public._horarios_vagos(_barbearia_id,
      ARRAY(SELECT jsonb_array_elements_text(r->'servicos'))::uuid[], (r->>'duracao')::int, _barbeiro_id, _data, NULL) l
      GROUP BY l.horario, l.inicio ORDER BY l.inicio;
  ELSE
    RETURN QUERY SELECT l.horario, l.inicio, array_agg(l.barbeiro_id)
      FROM public._horarios_livres(_barbearia_id, _servico_id, _barbeiro_id, _data, _agendamento) l
      GROUP BY l.horario, l.inicio ORDER BY l.inicio;
  END IF;
END; $$;

DROP FUNCTION public.buscar_horarios_publico(text, uuid, uuid, date);
CREATE FUNCTION public.buscar_horarios_publico(_slug text, _servico_id uuid, _barbeiro_id uuid, _data date, _itens jsonb DEFAULT NULL, _agendamento uuid DEFAULT NULL)
RETURNS TABLE(horario text, inicio timestamptz, barbeiros uuid[])
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
DECLARE v_loja uuid; r jsonb;
BEGIN
  SELECT id INTO v_loja FROM public.barbearias WHERE slug = _slug;
  IF _agendamento IS NOT NULL AND EXISTS (SELECT 1 FROM public.agendamentos WHERE id = _agendamento AND barbearia_id = v_loja) THEN
    RETURN QUERY SELECT l.horario, l.inicio, array_agg(l.barbeiro_id)
      FROM public._horarios_livres(v_loja, _servico_id, _barbeiro_id, _data, _agendamento) l
      GROUP BY l.horario, l.inicio ORDER BY l.inicio;
    RETURN;
  END IF;
  r := public._resolver_itens(v_loja, NULL, coalesce(_itens, jsonb_build_array(jsonb_build_object('servico_id', _servico_id))), true);
  IF NOT (r->>'ok')::boolean THEN RETURN; END IF;
  RETURN QUERY SELECT l.horario, l.inicio, array_agg(l.barbeiro_id) FROM public._horarios_vagos(v_loja,
    ARRAY(SELECT jsonb_array_elements_text(r->'servicos'))::uuid[], (r->>'duracao')::int, _barbeiro_id, _data, NULL) l
    GROUP BY l.horario, l.inicio ORDER BY l.inicio;
END; $$;

DROP FUNCTION public._criar_agendamento(uuid, uuid, uuid, uuid, text, text, text, boolean, text);
CREATE FUNCTION public._criar_agendamento(_barbearia_id uuid, _barbeiro_id uuid, _servico_id uuid, _produto_id uuid, _data_hora text, _cliente text, _whatsapp text, _encaixe boolean, _status text, _itens jsonb DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_fuso text; v_ini timestamptz; v_dur int; v_prod numeric := 0; v_barb uuid; v_id uuid; v_total numeric;
  v_pedido jsonb := coalesce(_itens, jsonb_build_array(jsonb_build_object('servico_id', _servico_id)));
  r jsonb; v_servicos uuid[];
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
  IF _produto_id IS NOT NULL THEN
    SELECT greatest(0, preco - 10) INTO v_prod FROM public.produtos WHERE id = _produto_id AND barbearia_id = _barbearia_id;
    IF v_prod IS NULL THEN RETURN jsonb_build_object('ok', false, 'codigo', 'invalido', 'erro', 'Produto inválido.'); END IF;
  END IF;
  IF _barbeiro_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.barbeiros WHERE id = _barbeiro_id AND barbearia_id = _barbearia_id) THEN
    RETURN jsonb_build_object('ok', false, 'codigo', 'invalido', 'erro', 'Barbeiro inválido.');
  END IF;
  r := public._resolver_itens(_barbearia_id, _barbeiro_id, v_pedido, false);
  IF NOT (r->>'ok')::boolean THEN RETURN r; END IF;
  v_servicos := ARRAY(SELECT jsonb_array_elements_text(r->'servicos'))::uuid[];
  v_dur := (r->>'duracao')::int;
  IF _encaixe THEN
    IF _barbeiro_id IS NULL THEN RETURN jsonb_build_object('ok', false, 'codigo', 'invalido', 'erro', 'Escolha o barbeiro para o encaixe.'); END IF;
    v_barb := _barbeiro_id;
  ELSE
    SELECT l.barbeiro_id INTO v_barb FROM public._horarios_vagos(_barbearia_id, v_servicos, v_dur, _barbeiro_id, (_data_hora::timestamp)::date, NULL) l
    WHERE l.inicio = v_ini LIMIT 1;
    IF v_barb IS NULL THEN RETURN v_indisp; END IF;
  END IF;
  -- Com o profissional definido, o preço próprio dele passa a valer.
  r := public._resolver_itens(_barbearia_id, v_barb, v_pedido, false);
  v_total := (r->>'preco')::numeric + v_prod;
  BEGIN
    INSERT INTO public.agendamentos (barbearia_id, cliente, cliente_whatsapp, barbeiro_id, servico_id, produto_id,
      data_hora, inicio, fim, status, total, lido, encaixe, resumo)
    VALUES (_barbearia_id, _cliente, _whatsapp, v_barb, v_servicos[1], _produto_id,
      _data_hora, v_ini, v_ini + make_interval(mins => v_dur), _status, v_total, false, _encaixe,
      (SELECT string_agg(x->>'nome', ' + ' ORDER BY n) FROM jsonb_array_elements(r->'linhas') WITH ORDINALITY t(x, n)))
    RETURNING id INTO v_id;
  EXCEPTION WHEN exclusion_violation OR unique_violation THEN RETURN v_indisp;
  END;
  INSERT INTO public.agendamento_itens (barbearia_id, agendamento_id, ordem, tipo, servico_id, variacao_id, adicional_id, nome, duracao, preco)
  SELECT _barbearia_id, v_id, n, x->>'tipo', (x->>'servico_id')::uuid, (x->>'variacao_id')::uuid, (x->>'adicional_id')::uuid,
    x->>'nome', (x->>'duracao')::int, (x->>'preco')::numeric
  FROM jsonb_array_elements(r->'linhas') WITH ORDINALITY t(x, n);
  RETURN jsonb_build_object('ok', true, 'id', v_id, 'barbearia_id', _barbearia_id, 'barbeiro_id', v_barb, 'total', v_total, 'inicio', v_ini);
END; $$;

REVOKE ALL ON FUNCTION public._resolver_itens(uuid, uuid, jsonb, boolean), public._horarios_vagos(uuid, uuid[], int, uuid, date, uuid),
  public._criar_agendamento(uuid, uuid, uuid, uuid, text, text, text, boolean, text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.buscar_horarios(uuid, uuid, uuid, date, jsonb, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.buscar_horarios(uuid, uuid, uuid, date, jsonb, uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.buscar_horarios_publico(text, uuid, uuid, date, jsonb, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.buscar_horarios_publico(text, uuid, uuid, date, jsonb, uuid) TO anon, authenticated, service_role;

-- Abaixo: funções existentes com os ajustes da fase 2.

DROP FUNCTION public.criar_agendamento(_slug text, _barbeiro_id uuid, _servico_id uuid, _produto_id uuid, _data_hora text, _cliente text, _whatsapp text, _chave_ip text, _segredo text);

CREATE OR REPLACE FUNCTION public.criar_agendamento(_slug text, _barbeiro_id uuid, _servico_id uuid, _produto_id uuid, _data_hora text, _cliente text, _whatsapp text, _chave_ip text, _segredo text, _itens jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  b public.barbearias%ROWTYPE;
  v_tel text := public.telefone_canonico(coalesce(_whatsapp, ''));
  v_nome text := btrim(coalesce(_cliente, ''));
  v_abertos int; r jsonb;
BEGIN
  SELECT * INTO b FROM public.barbearias WHERE slug = _slug;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'codigo', 'invalido', 'erro', 'Barbearia não encontrada.'); END IF;
  IF (SELECT count(*) FROM public.tentativas_agendamento
      WHERE chave = 'ip:' || _chave_ip AND created_at > now() - interval '1 hour') >= b.limite_tentativas_hora
     OR (length(v_tel) > 0 AND (SELECT count(*) FROM public.tentativas_agendamento
      WHERE barbearia_id = b.id AND chave = 'tel:' || v_tel AND created_at > now() - interval '1 hour') >= b.limite_tentativas_hora) THEN
    RETURN jsonb_build_object('ok', false, 'codigo', 'limite', 'erro', 'Muitas tentativas. Tente novamente daqui a uma hora.');
  END IF;
  INSERT INTO public.tentativas_agendamento (barbearia_id, chave) VALUES (b.id, 'ip:' || _chave_ip);
  IF length(v_tel) > 0 THEN
    INSERT INTO public.tentativas_agendamento (barbearia_id, chave) VALUES (b.id, 'tel:' || v_tel);
  END IF;
  IF char_length(v_nome) < 2 OR char_length(v_nome) > 120 THEN
    RETURN jsonb_build_object('ok', false, 'codigo', 'invalido', 'erro', 'Informe seu nome.');
  END IF;
  IF NOT public.telefone_valido(v_tel) THEN
    RETURN jsonb_build_object('ok', false, 'codigo', 'invalido', 'erro', 'Informe um WhatsApp válido com DDD.');
  END IF;
  IF public.cliente_bloqueado(b.id, v_tel) THEN RETURN jsonb_build_object('ok', false, 'codigo', 'bloqueado', 'erro', 'Não foi possível agendar por aqui. Fale com o estabelecimento.'); END IF;
  SELECT count(*) INTO v_abertos FROM public.agendamentos a
  WHERE a.barbearia_id = b.id AND public.telefone_canonico(a.cliente_whatsapp) = v_tel
    AND a.status IN ('pendente', 'confirmado') AND a.inicio > now();
  IF v_abertos >= b.max_agendamentos_abertos THEN
    RETURN jsonb_build_object('ok', false, 'codigo', 'abertos', 'erro',
      format('Você já tem %s agendamento(s) em aberto. Fale com a barbearia para marcar mais.', v_abertos));
  END IF;
  r := public._resolver_itens(b.id, NULL, coalesce(_itens, jsonb_build_array(jsonb_build_object('servico_id', _servico_id))), true);
  IF NOT (r->>'ok')::boolean THEN RETURN r; END IF;
  r := public._criar_agendamento(b.id, _barbeiro_id, _servico_id, _produto_id, _data_hora, v_nome, v_tel, false, 'pendente', _itens);
  IF (r->>'ok')::boolean THEN
    r := r || jsonb_build_object('token', public.gerar_token_agendamento((r->>'id')::uuid, _segredo));
  END IF;
  RETURN r;
END; $function$;
REVOKE ALL ON FUNCTION public.criar_agendamento(text, uuid, uuid, uuid, text, text, text, text, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.criar_agendamento(text, uuid, uuid, uuid, text, text, text, text, text, jsonb) TO service_role;

DROP FUNCTION public.painel_criar_agendamento(_barbearia_id uuid, _barbeiro_id uuid, _servico_id uuid, _produto_id uuid, _data_hora text, _cliente text, _whatsapp text, _encaixe boolean, _status text);

CREATE OR REPLACE FUNCTION public.painel_criar_agendamento(_barbearia_id uuid, _barbeiro_id uuid, _servico_id uuid, _produto_id uuid, _data_hora text, _cliente text, _whatsapp text, _encaixe boolean DEFAULT false, _status text DEFAULT 'confirmado'::text, _itens jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.owns_barbearia(_barbearia_id) THEN RETURN jsonb_build_object('ok', false, 'codigo', 'sem_acesso', 'erro', 'Sem acesso a esta barbearia.'); END IF;
  IF _status NOT IN ('pendente', 'confirmado') THEN RETURN jsonb_build_object('ok', false, 'codigo', 'invalido', 'erro', 'Status inválido.'); END IF;
  IF char_length(btrim(coalesce(_cliente, ''))) < 2 THEN RETURN jsonb_build_object('ok', false, 'codigo', 'invalido', 'erro', 'Informe o nome do cliente.'); END IF;
  RETURN public._criar_agendamento(_barbearia_id, _barbeiro_id, _servico_id, _produto_id, _data_hora,
    btrim(_cliente), public.telefone_canonico(coalesce(_whatsapp, '')), coalesce(_encaixe, false), _status, _itens);
END; $function$;
REVOKE ALL ON FUNCTION public.painel_criar_agendamento(uuid, uuid, uuid, uuid, text, text, text, boolean, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.painel_criar_agendamento(uuid, uuid, uuid, uuid, text, text, text, boolean, text, jsonb) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.ia_criar_agendamento(_barbearia_id uuid, _telefone text, _servico_id uuid, _barbeiro_id uuid, _data_hora text, _nome text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_tel text := public.telefone_canonico(coalesce(_telefone, '')); v_nome text := btrim(coalesce(_nome, ''));
  v_max int; v_abertos int; r jsonb;
BEGIN
  IF char_length(v_nome) < 2 OR char_length(v_nome) > 120 THEN RETURN jsonb_build_object('ok', false, 'codigo', 'invalido', 'erro', 'Nome do cliente ausente.'); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.servicos WHERE id = _servico_id AND barbearia_id = _barbearia_id) THEN
    RETURN jsonb_build_object('ok', false, 'codigo', 'invalido', 'erro', 'Serviço inválido.');
  END IF;
  IF _barbeiro_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.barbeiros WHERE id = _barbeiro_id AND barbearia_id = _barbearia_id AND ativo) THEN
    RETURN jsonb_build_object('ok', false, 'codigo', 'invalido', 'erro', 'Barbeiro inválido.');
  END IF;
  IF public.cliente_bloqueado(_barbearia_id, v_tel) THEN RETURN jsonb_build_object('ok', false, 'codigo', 'bloqueado', 'erro', 'Não foi possível agendar por aqui. Fale com o estabelecimento.'); END IF;
  SELECT max_agendamentos_abertos INTO v_max FROM public.barbearias WHERE id = _barbearia_id;
  SELECT count(*) INTO v_abertos FROM public.agendamentos a WHERE a.barbearia_id = _barbearia_id
    AND public.telefone_canonico(a.cliente_whatsapp) = v_tel AND a.status IN ('pendente', 'confirmado') AND a.inicio > now();
  IF v_abertos >= v_max THEN RETURN jsonb_build_object('ok', false, 'codigo', 'abertos', 'erro', format('Cliente já tem %s agendamento(s) em aberto.', v_abertos)); END IF;
  r := public._resolver_itens(_barbearia_id, NULL, jsonb_build_array(jsonb_build_object('servico_id', _servico_id)), true);
  IF NOT (r->>'ok')::boolean THEN RETURN r; END IF;
  r := public._criar_agendamento(_barbearia_id, _barbeiro_id, _servico_id, NULL, _data_hora, v_nome, v_tel, false, 'pendente');
  IF (r->>'ok')::boolean THEN
    UPDATE public.agendamentos SET origem = 'whatsapp_ia' WHERE id = (r->>'id')::uuid;
    r := r || (SELECT jsonb_build_object('servico', s.nome, 'barbeiro', br.nome, 'inicio_local', _data_hora)
      FROM public.agendamentos a JOIN public.servicos s ON s.id = a.servico_id LEFT JOIN public.barbeiros br ON br.id = a.barbeiro_id WHERE a.id = (r->>'id')::uuid);
  END IF;
  RETURN r;
END; $function$;

CREATE OR REPLACE FUNCTION public._remarcar_agendamento(_id uuid, _data_hora text, _encaixe boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE a public.agendamentos%ROWTYPE; v_fuso text; v_ini timestamptz; v_dur int; v_barb uuid;
  v_indisp jsonb := jsonb_build_object('ok', false, 'codigo', 'horario_indisponivel', 'erro', 'Este horário não está mais disponível. Escolha outro.');
BEGIN
  SELECT * INTO a FROM public.agendamentos WHERE id = _id;
  IF NOT FOUND OR a.status NOT IN ('pendente', 'confirmado') THEN
    RETURN jsonb_build_object('ok', false, 'codigo', 'invalido', 'erro', 'Agendamento não pode ser remarcado.');
  END IF;
  IF _data_hora !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$' THEN RETURN jsonb_build_object('ok', false, 'codigo', 'invalido', 'erro', 'Data ou horário inválido.'); END IF;
  SELECT fuso INTO v_fuso FROM public.barbearias WHERE id = a.barbearia_id;
  BEGIN v_ini := (_data_hora::timestamp) AT TIME ZONE v_fuso;
  EXCEPTION WHEN others THEN RETURN jsonb_build_object('ok', false, 'codigo', 'invalido', 'erro', 'Data ou horário inválido.'); END;
  SELECT duracao + margem_min INTO v_dur FROM public.servicos WHERE id = a.servico_id;
  v_dur := COALESCE(v_dur, extract(epoch FROM (a.fim - a.inicio))::int / 60, 30);
  IF EXISTS (SELECT 1 FROM public.agendamento_itens WHERE agendamento_id = a.id) THEN
    v_dur := extract(epoch FROM (a.fim - a.inicio))::int / 60;
  END IF;
  IF _encaixe THEN
    v_barb := a.barbeiro_id;
    IF v_barb IS NULL THEN RETURN jsonb_build_object('ok', false, 'codigo', 'invalido', 'erro', 'Defina o barbeiro antes do encaixe.'); END IF;
  ELSE
    SELECT l.barbeiro_id INTO v_barb FROM public._horarios_livres(a.barbearia_id, a.servico_id, a.barbeiro_id, (_data_hora::timestamp)::date, a.id) l
    WHERE l.inicio = v_ini LIMIT 1;
    IF v_barb IS NULL THEN RETURN v_indisp; END IF;
  END IF;
  BEGIN
    UPDATE public.agendamentos SET inicio = v_ini, fim = v_ini + make_interval(mins => v_dur), barbeiro_id = v_barb, encaixe = _encaixe
    WHERE id = _id;
  EXCEPTION WHEN exclusion_violation OR unique_violation THEN RETURN v_indisp;
  END;
  RETURN jsonb_build_object('ok', true, 'id', _id, 'barbeiro_id', v_barb, 'inicio', v_ini);
END; $function$;

CREATE OR REPLACE FUNCTION public.detalhes_agendamento(_token text, _segredo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_id uuid; r jsonb; v_pode jsonb;
BEGIN
  v_id := public._verificar_token(_token, _segredo);
  IF v_id IS NULL THEN RETURN jsonb_build_object('ok', false, 'codigo', 'link_invalido', 'erro', 'Este link expirou ou não é válido.'); END IF;
  v_pode := public._cliente_pode_alterar(v_id, _token, NULL, _segredo);
  SELECT jsonb_build_object('ok', true, 'id', a.id, 'status', a.status, 'inicio', a.inicio,
      'data_hora', to_char(a.inicio AT TIME ZONE b.fuso, 'YYYY-MM-DD"T"HH24:MI'), 'cliente', a.cliente, 'total', a.total,
      'servico', jsonb_build_object('id', s.id, 'nome', coalesce(nullif(a.resumo, ''), s.nome), 'duracao', coalesce(extract(epoch FROM (a.fim - a.inicio))::int / 60, s.duracao)),
      'barbeiro', jsonb_build_object('id', x.id, 'nome', x.nome),
      'barbearia', jsonb_build_object('nome', b.nome, 'slug', b.slug, 'whatsapp', b.whatsapp, 'fuso', b.fuso,
         'cor_destaque', b.cor_destaque, 'prazo_cancelamento_min', b.prazo_cancelamento_min, 'antecedencia_max_dias', b.antecedencia_max_dias),
      'pode_alterar', (v_pode->>'ok')::boolean, 'motivo', v_pode->>'erro')
  INTO r
  FROM public.agendamentos a JOIN public.barbearias b ON b.id = a.barbearia_id
  LEFT JOIN public.servicos s ON s.id = a.servico_id LEFT JOIN public.barbeiros x ON x.id = a.barbeiro_id
  WHERE a.id = v_id;
  RETURN r;
END; $function$;

CREATE OR REPLACE FUNCTION public.fin_relatorio(_barbearia_id uuid, _inicio date, _fim date, _barbeiro_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_fuso text; v_barb uuid := _barbeiro_id; v_dono boolean; r jsonb;
BEGIN
  IF _fim < _inicio OR _fim - _inicio > 400 THEN RAISE EXCEPTION 'Período inválido.'; END IF;
  v_dono := public.owns_barbearia(_barbearia_id);
  IF NOT v_dono THEN
    SELECT id INTO v_barb FROM public.barbeiros WHERE barbearia_id = _barbearia_id AND user_id = auth.uid() AND user_id IS NOT NULL;
    IF v_barb IS NULL THEN RETURN NULL; END IF;
  END IF;
  IF NOT public.recurso_liberado(_barbearia_id, 'relatorios') THEN RETURN jsonb_build_object('bloqueado', true); END IF;
  SELECT fuso INTO v_fuso FROM public.barbearias WHERE id = _barbearia_id;

  WITH a AS (
    SELECT x.*, (x.inicio AT TIME ZONE v_fuso) loc, (x.inicio AT TIME ZONE v_fuso)::date dia,
      coalesce(p.preco, 0) preco_produto, greatest(x.total - coalesce(p.preco, 0), 0) valor_servico
    FROM public.agendamentos x LEFT JOIN public.produtos p ON p.id = x.produto_id
    WHERE x.barbearia_id = _barbearia_id AND x.inicio IS NOT NULL
      AND (x.inicio AT TIME ZONE v_fuso)::date BETWEEN _inicio AND _fim
      AND (v_barb IS NULL OR x.barbeiro_id = v_barb)
  ), c AS (SELECT * FROM a WHERE status = 'concluido'),
  ped AS (
    SELECT p.*, (p.created_at AT TIME ZONE v_fuso)::date dia FROM public.pedidos p
    WHERE p.barbearia_id = _barbearia_id AND (p.created_at AT TIME ZONE v_fuso)::date BETWEEN _inicio AND _fim
      AND (v_barb IS NULL OR p.barbeiro_id = v_barb)
  ), pedok AS (SELECT * FROM ped WHERE status IN ('pago','entregue')),
  dias AS (SELECT d::date dia FROM generate_series(_inicio, _fim, interval '1 day') d),
  cap AS (  -- minutos de expediente por barbeiro no período
    SELECT h.barbeiro_id, sum(extract(epoch FROM (h.fim - h.inicio)) / 60) minutos
    FROM dias JOIN public.barbeiro_horarios h ON h.barbearia_id = _barbearia_id AND h.dia_semana = extract(dow FROM dias.dia)
    JOIN public.barbeiros b ON b.id = h.barbeiro_id AND b.ativo
    WHERE (v_barb IS NULL OR h.barbeiro_id = v_barb) GROUP BY h.barbeiro_id
  ), ocup AS (
    SELECT barbeiro_id, sum(extract(epoch FROM (fim - inicio)) / 60) minutos FROM a
    WHERE status IN ('pendente','confirmado','concluido') AND fim IS NOT NULL GROUP BY barbeiro_id
  ), itens AS (
    SELECT i.produto_id, i.quantidade, i.preco * i.quantidade valor FROM public.pedido_itens i JOIN pedok ON pedok.id = i.pedido_id
    UNION ALL SELECT produto_id, 1, preco_produto FROM c WHERE produto_id IS NOT NULL
  )
  SELECT jsonb_build_object(
    'barbeiro_id', v_barb, 'dono', v_dono,
    'kpis', jsonb_build_object(
      'faturamento_servicos', (SELECT coalesce(sum(valor_servico), 0) FROM c),
      'faturamento_loja', (SELECT coalesce(sum(preco_produto), 0) FROM c) + (SELECT coalesce(sum(total), 0) FROM pedok),
      'atendimentos', (SELECT count(*) FROM c),
      'pedidos', (SELECT count(*) FROM pedok) + (SELECT count(*) FROM c WHERE produto_id IS NOT NULL),
      'cancelamentos', (SELECT count(*) FROM a WHERE status = 'cancelado'),
      'faltas', (SELECT count(*) FROM a WHERE status = 'falta'),
      'despesas', CASE WHEN v_dono THEN (SELECT coalesce(sum(valor), 0) FROM public.despesas WHERE barbearia_id = _barbearia_id AND data BETWEEN _inicio AND _fim) ELSE 0 END,
      'ocupacao', (SELECT round(100 * coalesce((SELECT sum(minutos) FROM ocup), 0) / nullif((SELECT sum(minutos) FROM cap), 0), 1))
    ),
    'serie', (SELECT jsonb_agg(jsonb_build_object('dia', dias.dia,
        'servicos', coalesce((SELECT sum(valor_servico) FROM c WHERE c.dia = dias.dia), 0),
        'loja', coalesce((SELECT sum(preco_produto) FROM c WHERE c.dia = dias.dia), 0) + coalesce((SELECT sum(total) FROM pedok WHERE pedok.dia = dias.dia), 0),
        'atendimentos', (SELECT count(*) FROM c WHERE c.dia = dias.dia)) ORDER BY dias.dia) FROM dias),
    'por_servico', coalesce((SELECT jsonb_agg(t ORDER BY t.faturamento DESC) FROM (
        SELECT z.nome, count(*) quantidade, sum(z.valor) faturamento FROM (
          SELECT i.nome, i.preco valor FROM c JOIN public.agendamento_itens i ON i.agendamento_id = c.id
          UNION ALL
          SELECT coalesce(s.nome, 'Sem serviço'), c.valor_servico FROM c LEFT JOIN public.servicos s ON s.id = c.servico_id
          WHERE NOT EXISTS (SELECT 1 FROM public.agendamento_itens i WHERE i.agendamento_id = c.id)
        ) z GROUP BY z.nome) t), '[]'),
    'por_pagamento', coalesce((SELECT jsonb_agg(t ORDER BY t.valor DESC) FROM (
        SELECT coalesce(forma_pagamento, 'nao_informado') forma, sum(v) valor, count(*) quantidade FROM (
          SELECT forma_pagamento, total v FROM c UNION ALL SELECT forma_pagamento, total FROM pedok) z GROUP BY 1) t), '[]'),
    'mapa_calor', coalesce((SELECT jsonb_agg(t) FROM (
        SELECT extract(dow FROM loc)::int dia_semana, extract(hour FROM loc)::int hora, count(*) quantidade
        FROM a WHERE status IN ('pendente','confirmado','concluido') GROUP BY 1, 2) t), '[]'),
    'equipe', coalesce((SELECT jsonb_agg(t ORDER BY t.faturamento DESC, t.atendimentos DESC) FROM (
        SELECT b.id, b.nome, count(c.id) atendimentos, coalesce(sum(c.total), 0) faturamento,
          CASE WHEN count(c.id) > 0 THEN round(sum(c.total) / count(c.id), 2) ELSE 0 END ticket_medio,
          round(100 * coalesce((SELECT minutos FROM ocup WHERE ocup.barbeiro_id = b.id), 0) / nullif((SELECT minutos FROM cap WHERE cap.barbeiro_id = b.id), 0), 1) ocupacao
        FROM public.barbeiros b LEFT JOIN c ON c.barbeiro_id = b.id
        WHERE b.barbearia_id = _barbearia_id AND (b.ativo OR c.id IS NOT NULL) AND (v_barb IS NULL OR b.id = v_barb)
        GROUP BY b.id, b.nome) t), '[]'),
    'loja', jsonb_build_object(
      'pedidos_status', coalesce((SELECT jsonb_object_agg(status, n) FROM (SELECT status, count(*) n FROM ped GROUP BY 1) t), '{}'),
      'mais_vendidos', coalesce((SELECT jsonb_agg(t ORDER BY t.quantidade DESC) FROM (
          SELECT coalesce(p.nome, 'Produto removido') nome, sum(itens.quantidade) quantidade, sum(itens.valor) faturamento
          FROM itens LEFT JOIN public.produtos p ON p.id = itens.produto_id GROUP BY 1 LIMIT 10) t), '[]'),
      'estoque_baixo', CASE WHEN v_dono THEN coalesce((SELECT jsonb_agg(jsonb_build_object('nome', nome, 'estoque', estoque, 'minimo', estoque_minimo) ORDER BY estoque)
          FROM public.produtos WHERE barbearia_id = _barbearia_id AND estoque <= estoque_minimo), '[]') ELSE '[]' END
    )
  ) INTO r;
  RETURN r;
END $function$;

CREATE OR REPLACE FUNCTION public.catalogo_publico(_slug text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT jsonb_build_object(
 'barbearia',jsonb_build_object('id',b.id,'nome',b.nome,'slug',b.slug,'logo',b.logo,'banner',b.banner,'cor_destaque',b.cor_destaque,'endereco',b.endereco,'whatsapp',b.whatsapp,'plano',b.plano,'fuso',b.fuso,'passo_grade',b.passo_grade,'antecedencia_min',b.antecedencia_min,'antecedencia_max_dias',b.antecedencia_max_dias,'prazo_cancelamento_min',b.prazo_cancelamento_min,'redes_sociais',b.redes_sociais,'fidelidade_ativa',b.fidelidade_ativa,'google_place_id',b.google_place_id,'localizacao_endereco',b.localizacao_endereco,'disponivel',public.acesso_barbearia(b.id)<>'leitura','cartao_presente_publico',b.cartao_presente_publico,'cartao_presente_valores',b.cartao_presente_valores,'segmento',b.segmento,'aniversario_publico',b.aniversario_publico),
 'barbeiros',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',x.id,'barbearia_id',x.barbearia_id,'nome',x.nome,'foto',x.foto,'especialidades',x.especialidades,'avaliacao',x.avaliacao,'horarios',x.horarios,'portfolio',x.portfolio) ORDER BY x.created_at) FROM public.barbeiros x WHERE x.barbearia_id=b.id AND x.ativo),'[]'),
 'servicos',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',x.id,'barbearia_id',x.barbearia_id,'nome',x.nome,'categoria',x.categoria,'duracao',x.duracao,'margem_min',x.margem_min,'preco',x.preco,'descricao',x.descricao,
    'variacoes',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',v.id,'nome',v.nome,'duracao',v.duracao,'preco',v.preco) ORDER BY v.ordem) FROM public.servico_variacoes v WHERE v.servico_id=x.id),'[]'),
    'adicionais',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',ad.id,'nome',ad.nome,'duracao',ad.duracao,'preco',ad.preco) ORDER BY ad.created_at) FROM public.servico_adicionais sa JOIN public.adicionais ad ON ad.id=sa.adicional_id WHERE sa.servico_id=x.id AND ad.ativo),'[]'),
    'inclui',COALESCE((SELECT jsonb_agg(s2.nome ORDER BY s2.nome) FROM public.combo_itens ci JOIN public.servicos s2 ON s2.id=ci.servico_id WHERE ci.combo_id=x.id),'[]')
  ) ORDER BY cat.ordem NULLS LAST, x.categoria, x.created_at) FROM public.servicos x LEFT JOIN public.servico_categorias cat ON cat.barbearia_id=x.barbearia_id AND cat.nome=x.categoria WHERE x.barbearia_id=b.id AND x.ativo AND x.online),'[]'),
 'barbeiro_servicos',COALESCE((SELECT jsonb_agg(jsonb_build_object('barbeiro_id',x.barbeiro_id,'servico_id',x.servico_id,'preco',x.preco)) FROM public.barbeiro_servicos x WHERE x.barbearia_id=b.id),'[]'),
 'produtos',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',x.id,'barbearia_id',x.barbearia_id,'nome',x.nome,'foto',x.foto,'descricao',x.descricao,'preco',public.preco_efetivo_produto(x),'preco_original',x.preco,
    'promocao_fim',CASE WHEN public.preco_efetivo_produto(x) < x.preco THEN x.promocao_fim END,
    'categoria',x.categoria,'fotos',x.fotos,'mais_vendido',x.id IN (SELECT public.produtos_mais_vendidos(b.id)),
    'estoque',x.estoque,'comissao_barbeiro',0,'servicos_relacionados',x.servicos_relacionados) ORDER BY x.created_at) FROM public.produtos x WHERE x.barbearia_id=b.id),'[]'),
 'horarios',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',x.id,'barbearia_id',x.barbearia_id,'dia_semana',x.dia_semana,'inicio',x.inicio,'fim',x.fim,'intervalo',x.intervalo,'ativo',x.ativo)) FROM public.horarios x WHERE x.barbearia_id=b.id),'[]'),
 'bloqueios',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',x.id,'barbearia_id',x.barbearia_id,'data',x.data,'hora',x.hora,'motivo','')) FROM public.bloqueios x WHERE x.barbearia_id=b.id AND x.data>=to_char((now() AT TIME ZONE b.fuso)::date,'YYYY-MM-DD')),'[]'),
 'planos',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',p.id,'tipo',p.tipo,'nome',p.nome,'descricao',p.descricao,'preco',p.preco,'duracao_dias',p.duracao_dias,
    'servicos',COALESCE((SELECT jsonb_agg(jsonb_build_object('servico_id',s.servico_id,'nome',sv.nome,'quantidade',s.quantidade)) FROM public.clube_plano_servicos s JOIN public.servicos sv ON sv.id=s.servico_id WHERE s.plano_id=p.id),'[]')) ORDER BY p.preco)
   FROM public.clube_planos p WHERE p.barbearia_id=b.id AND p.ativo),'[]'))
 FROM public.barbearias b WHERE b.slug=_slug;
$function$;
