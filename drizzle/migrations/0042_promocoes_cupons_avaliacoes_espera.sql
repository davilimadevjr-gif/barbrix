-- Fase 5 (parte 1): promoções, cupons, avaliações e lista de espera.

-- ---------- Promoções e cupons ----------
CREATE TABLE public.promocoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  nome text NOT NULL CHECK (char_length(btrim(nome)) BETWEEN 2 AND 60),
  tipo text NOT NULL CHECK (tipo IN ('percentual', 'valor')),
  valor numeric(10,2) NOT NULL CHECK (valor > 0),
  servico_ids uuid[] NOT NULL DEFAULT '{}',          -- vazio = todos
  dias_semana int[] NOT NULL DEFAULT '{}',           -- vazio = todos (0 = domingo)
  hora_inicio time,
  hora_fim time,
  data_inicio date,
  data_fim date,
  ativa boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (tipo <> 'percentual' OR valor <= 100),
  CHECK (hora_inicio IS NULL OR hora_fim IS NULL OR hora_inicio < hora_fim),
  CHECK (data_inicio IS NULL OR data_fim IS NULL OR data_inicio <= data_fim)
);
CREATE TABLE public.cupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  codigo text NOT NULL CHECK (codigo ~ '^[A-Z0-9]{3,20}$'),
  tipo text NOT NULL CHECK (tipo IN ('percentual', 'valor')),
  valor numeric(10,2) NOT NULL CHECK (valor > 0),
  minimo numeric(10,2) NOT NULL DEFAULT 0 CHECK (minimo >= 0),
  validade date,
  limite_usos int CHECK (limite_usos > 0),           -- vazio = sem limite
  limite_por_cliente int NOT NULL DEFAULT 1 CHECK (limite_por_cliente > 0),
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (barbearia_id, codigo),
  CHECK (tipo <> 'percentual' OR valor <= 100)
);
CREATE TABLE public.cupom_usos (
  agendamento_id uuid PRIMARY KEY REFERENCES public.agendamentos(id) ON DELETE CASCADE,
  cupom_id uuid NOT NULL REFERENCES public.cupons(id) ON DELETE CASCADE,
  telefone text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX cupom_usos_cupom_idx ON public.cupom_usos (cupom_id, telefone);
ALTER TABLE public.agendamentos
  ADD COLUMN desconto numeric(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN desconto_nome text;

-- Vale o maior desconto entre a melhor promoção e o cupom; eles não se somam.
CREATE FUNCTION public._calcular_desconto(_loja uuid, _linhas jsonb, _quando timestamp, _cupom text, _telefone text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_total numeric; v_desc numeric := 0; v_nome text; c public.cupons%ROWTYPE; v_cup numeric; v_codigo text := upper(btrim(coalesce(_cupom, '')));
  v_hoje date; v_usados int;
BEGIN
  SELECT coalesce(sum((x->>'preco')::numeric), 0) INTO v_total FROM jsonb_array_elements(_linhas) x;
  SELECT d, nome INTO v_desc, v_nome FROM (
    SELECT p.nome, round(CASE WHEN p.tipo = 'percentual' THEN base * p.valor / 100 ELSE least(p.valor, base) END, 2) AS d
    FROM public.promocoes p
    CROSS JOIN LATERAL (SELECT coalesce(sum((x->>'preco')::numeric), 0) AS base FROM jsonb_array_elements(_linhas) x
      WHERE p.servico_ids = '{}' OR (x->>'servico_id')::uuid = ANY (p.servico_ids)) b
    WHERE p.barbearia_id = _loja AND p.ativa
      AND (p.dias_semana = '{}' OR extract(dow FROM _quando)::int = ANY (p.dias_semana))
      AND (p.hora_inicio IS NULL OR _quando::time >= p.hora_inicio) AND (p.hora_fim IS NULL OR _quando::time < p.hora_fim)
      AND (p.data_inicio IS NULL OR _quando::date >= p.data_inicio) AND (p.data_fim IS NULL OR _quando::date <= p.data_fim)
  ) t WHERE d > 0 ORDER BY d DESC LIMIT 1;
  v_desc := coalesce(v_desc, 0);

  IF v_codigo <> '' THEN
    SELECT * INTO c FROM public.cupons WHERE barbearia_id = _loja AND codigo = v_codigo AND ativo;
    SELECT (now() AT TIME ZONE fuso)::date INTO v_hoje FROM public.barbearias WHERE id = _loja;
    IF c.id IS NULL OR c.validade < v_hoje THEN RETURN jsonb_build_object('ok', false, 'codigo', 'cupom', 'erro', 'Cupom inválido ou vencido.'); END IF;
    IF v_total < c.minimo THEN
      RETURN jsonb_build_object('ok', false, 'codigo', 'cupom', 'erro', 'Este cupom vale a partir de R$ ' || replace(c.minimo::text, '.', ',') || ' em serviços.');
    END IF;
    -- Reserva cancelada devolve o uso.
    SELECT count(*) INTO v_usados FROM public.cupom_usos u JOIN public.agendamentos a ON a.id = u.agendamento_id
      WHERE u.cupom_id = c.id AND a.status <> 'cancelado';
    IF v_usados >= c.limite_usos THEN RETURN jsonb_build_object('ok', false, 'codigo', 'cupom', 'erro', 'Este cupom já esgotou.'); END IF;
    IF _telefone IS NOT NULL AND (SELECT count(*) FROM public.cupom_usos u JOIN public.agendamentos a ON a.id = u.agendamento_id
      WHERE u.cupom_id = c.id AND u.telefone = public.telefone_canonico(_telefone) AND a.status <> 'cancelado') >= c.limite_por_cliente THEN
      RETURN jsonb_build_object('ok', false, 'codigo', 'cupom', 'erro', 'Você já usou este cupom.');
    END IF;
    v_cup := round(CASE WHEN c.tipo = 'percentual' THEN v_total * c.valor / 100 ELSE least(c.valor, v_total) END, 2);
    IF v_cup > v_desc THEN
      RETURN jsonb_build_object('ok', true, 'subtotal', v_total, 'desconto', v_cup, 'nome', 'Cupom ' || c.codigo, 'cupom_id', c.id);
    END IF;
  END IF;
  RETURN jsonb_build_object('ok', true, 'subtotal', v_total, 'desconto', v_desc, 'nome', v_nome, 'cupom_id', NULL);
END $$;

-- Aplica no agendamento recém-criado. Os itens são reduzidos na mesma proporção para os relatórios fecharem.
CREATE FUNCTION public._aplicar_desconto(_id uuid, _cupom text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.agendamentos%ROWTYPE; v_fuso text; v_linhas jsonb; r jsonb; v_desc numeric; v_sub numeric;
BEGIN
  SELECT * INTO a FROM public.agendamentos WHERE id = _id;
  SELECT fuso INTO v_fuso FROM public.barbearias WHERE id = a.barbearia_id;
  -- Trava o cupom para duas reservas simultâneas não passarem do limite.
  PERFORM 1 FROM public.cupons WHERE barbearia_id = a.barbearia_id AND codigo = upper(btrim(coalesce(_cupom, ''))) FOR UPDATE;
  SELECT coalesce(jsonb_agg(jsonb_build_object('servico_id', servico_id, 'preco', preco)), '[]') INTO v_linhas
    FROM public.agendamento_itens WHERE agendamento_id = _id;
  r := public._calcular_desconto(a.barbearia_id, v_linhas, a.inicio AT TIME ZONE v_fuso, _cupom, a.cliente_whatsapp);
  IF NOT (r->>'ok')::boolean THEN RETURN r; END IF;
  v_desc := (r->>'desconto')::numeric; v_sub := (r->>'subtotal')::numeric;
  IF v_desc > 0 THEN
    UPDATE public.agendamento_itens SET preco = round(preco * (v_sub - v_desc) / v_sub, 2) WHERE agendamento_id = _id;
    UPDATE public.agendamentos SET total = greatest(total - v_desc, 0), desconto = v_desc, desconto_nome = r->>'nome' WHERE id = _id;
    IF r->>'cupom_id' IS NOT NULL THEN
      INSERT INTO public.cupom_usos (agendamento_id, cupom_id, telefone) VALUES (_id, (r->>'cupom_id')::uuid, a.cliente_whatsapp);
    END IF;
  END IF;
  RETURN jsonb_build_object('ok', true, 'total', greatest(a.total - v_desc, 0), 'desconto', v_desc, 'nome', r->>'nome');
END $$;

ALTER FUNCTION public.criar_agendamento(text, uuid, uuid, uuid, text, text, text, text, text, jsonb) RENAME TO _reservar_online;
REVOKE ALL ON FUNCTION public._reservar_online(text, uuid, uuid, uuid, text, text, text, text, text, jsonb) FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.criar_agendamento(_slug text, _barbeiro_id uuid, _servico_id uuid, _produto_id uuid, _data_hora text, _cliente text,
  _whatsapp text, _chave_ip text, _segredo text, _itens jsonb DEFAULT NULL, _cupom text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r jsonb; d jsonb;
BEGIN
  BEGIN
    r := public._reservar_online(_slug, _barbeiro_id, _servico_id, _produto_id, _data_hora, _cliente, _whatsapp, _chave_ip, _segredo, _itens);
    IF NOT (r->>'ok')::boolean THEN RETURN r; END IF;
    d := public._aplicar_desconto((r->>'id')::uuid, _cupom);
    -- Cupom recusado desfaz a reserva inteira.
    IF NOT (d->>'ok')::boolean THEN RAISE EXCEPTION USING ERRCODE = 'P0002'; END IF;
  EXCEPTION WHEN SQLSTATE 'P0002' THEN
    -- A tentativa continua contando no limite, para não dar para adivinhar cupons.
    INSERT INTO public.tentativas_agendamento (barbearia_id, chave)
      SELECT id, 'ip:' || _chave_ip FROM public.barbearias WHERE slug = _slug;
    RETURN d;
  END;
  RETURN r || jsonb_build_object('total', d->'total', 'desconto', d->'desconto', 'desconto_nome', d->'nome');
END $$;
REVOKE ALL ON FUNCTION public.criar_agendamento(text, uuid, uuid, uuid, text, text, text, text, text, jsonb, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.criar_agendamento(text, uuid, uuid, uuid, text, text, text, text, text, jsonb, text) TO service_role;

-- Valor com desconto antes de confirmar.
CREATE FUNCTION public.previa_desconto(_slug text, _barbeiro_id uuid, _itens jsonb, _data_hora text, _cupom text, _chave_ip text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE b public.barbearias%ROWTYPE; r jsonb;
BEGIN
  SELECT * INTO b FROM public.barbearias WHERE slug = _slug;
  IF b.id IS NULL OR _data_hora !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$' THEN RETURN jsonb_build_object('ok', false, 'erro', 'Dados inválidos.'); END IF;
  IF btrim(coalesce(_cupom, '')) <> '' THEN
    IF (SELECT count(*) FROM public.tentativas_agendamento WHERE chave = 'cupom:' || _chave_ip AND created_at > now() - interval '1 hour') >= 20 THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'Muitas tentativas de cupom. Tente mais tarde.');
    END IF;
    INSERT INTO public.tentativas_agendamento (barbearia_id, chave) VALUES (b.id, 'cupom:' || _chave_ip);
  END IF;
  r := public._resolver_itens(b.id, _barbeiro_id, _itens, true);
  IF NOT (r->>'ok')::boolean THEN RETURN r; END IF;
  r := public._calcular_desconto(b.id, r->'linhas', _data_hora::timestamp, _cupom, NULL);
  RETURN r - 'cupom_id';
END $$;

-- ---------- Avaliações ----------
CREATE TABLE public.avaliacoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  agendamento_id uuid NOT NULL UNIQUE REFERENCES public.agendamentos(id) ON DELETE CASCADE,
  barbeiro_id uuid REFERENCES public.barbeiros(id) ON DELETE SET NULL,
  nome text NOT NULL,
  nota int NOT NULL CHECK (nota BETWEEN 1 AND 5),
  comentario text NOT NULL DEFAULT '' CHECK (char_length(comentario) <= 600),
  resposta text NOT NULL DEFAULT '' CHECK (char_length(resposta) <= 600),
  visivel boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX avaliacoes_loja_idx ON public.avaliacoes (barbearia_id, created_at DESC);

-- Só quem foi atendido avalia: telefone confirmado, atendimento concluído há menos de 90 dias, uma vez.
CREATE FUNCTION public.avaliar_atendimento(_slug text, _telefone text, _agendamento uuid, _nota int, _comentario text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.agendamentos%ROWTYPE;
BEGIN
  SELECT x.* INTO a FROM public.agendamentos x JOIN public.barbearias b ON b.id = x.barbearia_id
  WHERE x.id = _agendamento AND b.slug = _slug AND public.telefone_valido(_telefone)
    AND public.telefone_canonico(x.cliente_whatsapp) = public.telefone_canonico(_telefone)
    AND x.status = 'concluido' AND x.inicio > now() - interval '90 days';
  IF a.id IS NULL OR _nota IS NULL OR _nota < 1 OR _nota > 5 THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'Este atendimento não pode ser avaliado.');
  END IF;
  INSERT INTO public.avaliacoes (barbearia_id, agendamento_id, barbeiro_id, nome, nota, comentario)
  VALUES (a.barbearia_id, a.id, a.barbeiro_id, split_part(btrim(a.cliente), ' ', 1), _nota, left(btrim(coalesce(_comentario, '')), 600))
  ON CONFLICT (agendamento_id) DO NOTHING;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'erro', 'Você já avaliou este atendimento.'); END IF;
  RETURN jsonb_build_object('ok', true);
END $$;

-- O dono responde e oculta, mas não muda nota nem texto do cliente.
REVOKE ALL ON public.avaliacoes FROM anon, authenticated;
GRANT SELECT ON public.avaliacoes TO authenticated;
GRANT UPDATE (resposta, visivel) ON public.avaliacoes TO authenticated;

CREATE OR REPLACE FUNCTION public.reservas_do_cliente(_slug text, _telefone text, _segredo text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(jsonb_agg(r ORDER BY r.inicio DESC), '[]') FROM (
    SELECT a.id, a.inicio, a.status, a.total, coalesce(nullif(a.resumo, ''), s.nome) AS servico, a.servico_id, p.nome AS profissional,
      CASE WHEN a.status IN ('pendente', 'confirmado') AND a.inicio > now() THEN public.gerar_token_agendamento(a.id, _segredo) END AS token,
      a.status = 'concluido' AND a.inicio > now() - interval '90 days'
        AND NOT EXISTS (SELECT 1 FROM public.avaliacoes v WHERE v.agendamento_id = a.id) AS pode_avaliar
    FROM public.agendamentos a
    JOIN public.barbearias b ON b.id = a.barbearia_id
    LEFT JOIN public.servicos s ON s.id = a.servico_id
    LEFT JOIN public.barbeiros p ON p.id = a.barbeiro_id
    WHERE b.slug = _slug AND a.inicio IS NOT NULL AND public.telefone_valido(_telefone)
      AND public.telefone_canonico(a.cliente_whatsapp) = public.telefone_canonico(_telefone)
    ORDER BY a.inicio DESC LIMIT 50
  ) r;
$$;

-- Promoções em vigor e avaliações visíveis, para a página pública.
CREATE FUNCTION public.vitrine_publica(_slug text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'promocoes', coalesce((SELECT jsonb_agg(jsonb_build_object('id', p.id, 'nome', p.nome, 'tipo', p.tipo, 'valor', p.valor,
        'dias_semana', p.dias_semana, 'hora_inicio', p.hora_inicio, 'hora_fim', p.hora_fim, 'data_fim', p.data_fim,
        'servicos', (SELECT coalesce(jsonb_agg(s.nome ORDER BY s.nome), '[]') FROM public.servicos s WHERE s.id = ANY (p.servico_ids) AND s.barbearia_id = b.id)) ORDER BY p.created_at)
      FROM public.promocoes p WHERE p.barbearia_id = b.id AND p.ativa AND (p.data_fim IS NULL OR p.data_fim >= (now() AT TIME ZONE b.fuso)::date)), '[]'),
    'total', (SELECT count(*) FROM public.avaliacoes v WHERE v.barbearia_id = b.id AND v.visivel),
    'media', (SELECT round(avg(v.nota), 1) FROM public.avaliacoes v WHERE v.barbearia_id = b.id AND v.visivel),
    'avaliacoes', coalesce((SELECT jsonb_agg(t ORDER BY t.created_at DESC) FROM (
        SELECT v.id, v.nome, v.nota, v.comentario, v.resposta, v.created_at FROM public.avaliacoes v
        WHERE v.barbearia_id = b.id AND v.visivel ORDER BY v.created_at DESC LIMIT 20) t), '[]'))
  FROM public.barbearias b WHERE b.slug = _slug;
$$;

-- ---------- Lista de espera ----------
CREATE TABLE public.lista_espera (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  cliente text NOT NULL,
  telefone text NOT NULL,
  servico_id uuid NOT NULL REFERENCES public.servicos(id) ON DELETE CASCADE,
  barbeiro_id uuid REFERENCES public.barbeiros(id) ON DELETE CASCADE,
  data date NOT NULL,
  status text NOT NULL DEFAULT 'aguardando' CHECK (status IN ('aguardando', 'avisado', 'removido')),
  avisado_em timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX lista_espera_uma_vez ON public.lista_espera (barbearia_id, telefone, servico_id, data) WHERE status = 'aguardando';
CREATE INDEX lista_espera_fila_idx ON public.lista_espera (status, data);

CREATE FUNCTION public.entrar_lista_espera(_slug text, _cliente text, _telefone text, _servico_id uuid, _barbeiro_id uuid, _data date, _chave_ip text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE b public.barbearias%ROWTYPE; v_tel text := public.telefone_canonico(coalesce(_telefone, '')); v_nome text := btrim(coalesce(_cliente, '')); v_hoje date;
BEGIN
  SELECT * INTO b FROM public.barbearias WHERE slug = _slug;
  IF b.id IS NULL OR public.acesso_barbearia(b.id) = 'leitura' THEN RETURN jsonb_build_object('ok', false, 'erro', 'Lista de espera indisponível.'); END IF;
  IF (SELECT count(*) FROM public.tentativas_agendamento WHERE chave = 'espera:' || _chave_ip AND created_at > now() - interval '1 hour') >= 10 THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'Muitas tentativas. Tente novamente daqui a uma hora.');
  END IF;
  INSERT INTO public.tentativas_agendamento (barbearia_id, chave) VALUES (b.id, 'espera:' || _chave_ip);
  v_hoje := (now() AT TIME ZONE b.fuso)::date;
  IF char_length(v_nome) NOT BETWEEN 2 AND 120 OR NOT public.telefone_valido(v_tel) THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'Informe seu nome e um WhatsApp com DDD.');
  END IF;
  IF _data IS NULL OR _data < v_hoje OR _data > v_hoje + b.antecedencia_max_dias
     OR NOT EXISTS (SELECT 1 FROM public.servicos WHERE id = _servico_id AND barbearia_id = b.id AND ativo AND online)
     OR (_barbeiro_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.barbeiros WHERE id = _barbeiro_id AND barbearia_id = b.id AND ativo)) THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'Dados inválidos.');
  END IF;
  IF public.cliente_bloqueado(b.id, v_tel) THEN RETURN jsonb_build_object('ok', false, 'erro', 'Não foi possível entrar na lista. Fale com o estabelecimento.'); END IF;
  IF (SELECT count(*) FROM public.lista_espera WHERE barbearia_id = b.id AND telefone = v_tel AND status = 'aguardando' AND data >= v_hoje) >= 3 THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'Você já está em 3 listas de espera.');
  END IF;
  INSERT INTO public.lista_espera (barbearia_id, cliente, telefone, servico_id, barbeiro_id, data)
  VALUES (b.id, v_nome, v_tel, _servico_id, _barbeiro_id, _data)
  ON CONFLICT DO NOTHING;
  RETURN jsonb_build_object('ok', true);
END $$;

-- Quem já pode ser avisado: há horário livre. Um por serviço e dia a cada rodada, por ordem de chegada.
CREATE FUNCTION public.espera_reservar(_limite int DEFAULT 20) RETURNS TABLE (id uuid, barbearia_id uuid, slug text, barbearia text, cliente text, telefone text, data date)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
BEGIN
  RETURN QUERY
  WITH fila AS (
    SELECT DISTINCT ON (e.barbearia_id, e.servico_id, e.data) e.id, e.created_at
    FROM public.lista_espera e
    JOIN public.barbearias b ON b.id = e.barbearia_id
    JOIN public.whatsapp_config w ON w.barbearia_id = b.id AND w.ativo
    WHERE e.status = 'aguardando' AND e.data >= (now() AT TIME ZONE b.fuso)::date
      AND public.acesso_barbearia(b.id) <> 'leitura'
      AND EXISTS (SELECT 1 FROM public._horarios_livres(e.barbearia_id, e.servico_id, e.barbeiro_id, e.data))
    ORDER BY e.barbearia_id, e.servico_id, e.data, e.created_at
  ), marcados AS (
    UPDATE public.lista_espera e SET status = 'avisado', avisado_em = now()
    WHERE e.id IN (SELECT f.id FROM fila f ORDER BY f.created_at LIMIT least(greatest(_limite, 0), 100)) AND e.status = 'aguardando'
    RETURNING e.*
  )
  SELECT m.id, m.barbearia_id, b.slug, b.nome, m.cliente, m.telefone, m.data FROM marcados m JOIN public.barbearias b ON b.id = m.barbearia_id;
END $$;

-- ---------- Permissões ----------
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['promocoes', 'cupons', 'cupom_usos', 'avaliacoes', 'lista_espera'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['promocoes', 'cupons'] LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING ((select public.owns_barbearia(barbearia_id))) WITH CHECK ((select public.owns_barbearia(barbearia_id)))', t || '_dono', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.exigir_assinatura_ativa()', t || '_exigir_assinatura', t);
  END LOOP;
END $$;
REVOKE ALL ON public.cupom_usos FROM authenticated;
CREATE POLICY avaliacoes_dono_ler ON public.avaliacoes FOR SELECT TO authenticated USING ((select public.owns_barbearia(barbearia_id)));
CREATE POLICY avaliacoes_dono_responder ON public.avaliacoes FOR UPDATE TO authenticated
  USING ((select public.owns_barbearia(barbearia_id))) WITH CHECK ((select public.owns_barbearia(barbearia_id)));
REVOKE ALL ON public.lista_espera FROM authenticated;
GRANT SELECT, UPDATE ON public.lista_espera TO authenticated;
CREATE POLICY lista_espera_dono ON public.lista_espera FOR ALL TO authenticated
  USING ((select public.owns_barbearia(barbearia_id))) WITH CHECK ((select public.owns_barbearia(barbearia_id)));

REVOKE ALL ON FUNCTION public._calcular_desconto(uuid, jsonb, timestamp, text, text), public._aplicar_desconto(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.previa_desconto(text, uuid, jsonb, text, text, text), public.avaliar_atendimento(text, text, uuid, int, text),
  public.entrar_lista_espera(text, text, text, uuid, uuid, date, text), public.espera_reservar(int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.previa_desconto(text, uuid, jsonb, text, text, text), public.avaliar_atendimento(text, text, uuid, int, text),
  public.entrar_lista_espera(text, text, text, uuid, uuid, date, text), public.espera_reservar(int) TO service_role;
REVOKE ALL ON FUNCTION public.vitrine_publica(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vitrine_publica(text) TO anon, authenticated, service_role;
