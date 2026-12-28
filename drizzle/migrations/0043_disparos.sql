-- Fase 5 (parte 2): disparos pelo WhatsApp para os próprios clientes.

CREATE TABLE public.campanhas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  nome text NOT NULL CHECK (char_length(btrim(nome)) BETWEEN 2 AND 60),
  texto text NOT NULL CHECK (char_length(btrim(texto)) BETWEEN 5 AND 600),
  status text NOT NULL DEFAULT 'enviando' CHECK (status IN ('enviando', 'concluida', 'cancelada')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX campanhas_uma_ativa ON public.campanhas (barbearia_id) WHERE status = 'enviando';
CREATE TABLE public.campanha_envios (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  campanha_id uuid NOT NULL REFERENCES public.campanhas(id) ON DELETE CASCADE,
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  cliente_id uuid NOT NULL REFERENCES public.clientes(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'enviando', 'enviado', 'falhou', 'pulado')),
  enviado_em timestamptz,
  UNIQUE (campanha_id, cliente_id)
);
CREATE INDEX campanha_envios_fila_idx ON public.campanha_envios (status, barbearia_id);
CREATE INDEX campanha_envios_cliente_idx ON public.campanha_envios (cliente_id, enviado_em);

-- Quem pode receber: consentiu, não pediu para parar e não recebeu disparo nos últimos 7 dias.
CREATE FUNCTION public._campanha_publico(_loja uuid, _publico text, _dias int, _etiqueta text) RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT c.id FROM public.clientes c
  WHERE c.barbearia_id = _loja AND NOT c.optout AND c.consentimento_em IS NOT NULL AND NOT c.bloqueado_online
    AND public.telefone_valido(c.whatsapp)
    AND NOT EXISTS (SELECT 1 FROM public.campanha_envios e WHERE e.cliente_id = c.id AND e.enviado_em > now() - interval '7 days')
    AND CASE _publico
      WHEN 'todos' THEN true
      WHEN 'etiqueta' THEN _etiqueta = ANY (c.tags)
      WHEN 'sumidos' THEN (SELECT max(a.inicio) FROM public.agendamentos a WHERE a.barbearia_id = _loja AND a.status = 'concluido'
          AND public.telefone_canonico(a.cliente_whatsapp) = c.whatsapp) < now() - make_interval(days => greatest(coalesce(_dias, 60), 7))
      ELSE false END
  ORDER BY c.created_at DESC LIMIT 500;
$$;

CREATE FUNCTION public.campanha_contar(_barbearia_id uuid, _publico text, _dias int, _etiqueta text) RETURNS int
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.owns_barbearia(_barbearia_id) THEN RETURN 0; END IF;
  RETURN (SELECT count(*) FROM public._campanha_publico(_barbearia_id, _publico, _dias, _etiqueta));
END $$;

CREATE FUNCTION public.campanha_criar(_barbearia_id uuid, _nome text, _texto text, _publico text, _dias int, _etiqueta text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid; n int;
BEGIN
  IF NOT public.owns_barbearia(_barbearia_id) THEN RETURN jsonb_build_object('ok', false, 'erro', 'Sem acesso a este estabelecimento.'); END IF;
  IF public.acesso_barbearia(_barbearia_id) = 'leitura' THEN RETURN jsonb_build_object('ok', false, 'erro', 'Ative a assinatura para enviar.'); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.whatsapp_config WHERE barbearia_id = _barbearia_id AND ativo) THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'Conecte o WhatsApp antes de enviar.');
  END IF;
  IF char_length(btrim(coalesce(_nome, ''))) NOT BETWEEN 2 AND 60 OR char_length(btrim(coalesce(_texto, ''))) NOT BETWEEN 5 AND 600 THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'Informe um nome e uma mensagem de até 600 letras.');
  END IF;
  -- Muitos disparos no mesmo dia derrubam o número.
  IF (SELECT count(*) FROM public.campanhas WHERE barbearia_id = _barbearia_id AND created_at > now() - interval '1 day') >= 3 THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'Limite de 3 disparos por dia.');
  END IF;
  BEGIN
    INSERT INTO public.campanhas (barbearia_id, nome, texto) VALUES (_barbearia_id, btrim(_nome), btrim(_texto)) RETURNING id INTO v_id;
  EXCEPTION WHEN unique_violation THEN RETURN jsonb_build_object('ok', false, 'erro', 'Espere o disparo atual terminar ou cancele.');
  END;
  INSERT INTO public.campanha_envios (campanha_id, barbearia_id, cliente_id)
    SELECT v_id, _barbearia_id, p FROM public._campanha_publico(_barbearia_id, _publico, _dias, _etiqueta) p;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n = 0 THEN
    DELETE FROM public.campanhas WHERE id = v_id;
    RETURN jsonb_build_object('ok', false, 'erro', 'Nenhum cliente se encaixa nesse público.');
  END IF;
  RETURN jsonb_build_object('ok', true, 'total', n);
END $$;

CREATE FUNCTION public.campanha_cancelar(_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.campanhas SET status = 'cancelada' WHERE id = _id AND status = 'enviando' AND public.owns_barbearia(barbearia_id);
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'erro', 'Este disparo não está em andamento.'); END IF;
  UPDATE public.campanha_envios SET status = 'pulado' WHERE campanha_id = _id AND status = 'pendente';
  RETURN jsonb_build_object('ok', true);
END $$;

CREATE FUNCTION public.campanhas_resumo(_barbearia_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.owns_barbearia(_barbearia_id) THEN RETURN NULL; END IF;
  RETURN (SELECT coalesce(jsonb_agg(t ORDER BY t.created_at DESC), '[]') FROM (
    SELECT c.id, c.nome, c.texto, c.status, c.created_at, count(e.id) AS total,
      count(e.id) FILTER (WHERE e.status = 'enviado') AS enviados,
      count(e.id) FILTER (WHERE e.status = 'falhou') AS falhas,
      count(e.id) FILTER (WHERE e.status = 'pulado') AS pulados
    FROM public.campanhas c LEFT JOIN public.campanha_envios e ON e.campanha_id = c.id
    WHERE c.barbearia_id = _barbearia_id GROUP BY c.id ORDER BY c.created_at DESC LIMIT 20) t);
END $$;

-- Entrega ao agendador os próximos envios, só entre 9h e 20h da loja. Cada linha sai uma vez.
CREATE FUNCTION public.campanha_reservar(_por_loja int DEFAULT 10)
RETURNS TABLE (id bigint, barbearia_id uuid, barbearia text, nome text, telefone text, texto text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
BEGIN
  -- Quem pediu para parar depois de o disparo ser criado fica de fora.
  UPDATE public.campanha_envios e SET status = 'pulado' FROM public.clientes c
  WHERE c.id = e.cliente_id AND e.status = 'pendente' AND (c.optout OR c.bloqueado_online);
  UPDATE public.campanhas c SET status = 'concluida'
  WHERE c.status = 'enviando' AND NOT EXISTS (SELECT 1 FROM public.campanha_envios e WHERE e.campanha_id = c.id AND e.status IN ('pendente', 'enviando'));
  RETURN QUERY
  WITH fila AS (
    SELECT e.id, row_number() OVER (PARTITION BY e.barbearia_id ORDER BY e.id) AS n
    FROM public.campanha_envios e
    JOIN public.campanhas c ON c.id = e.campanha_id AND c.status = 'enviando'
    JOIN public.barbearias b ON b.id = e.barbearia_id
    JOIN public.whatsapp_config w ON w.barbearia_id = b.id AND w.ativo
    WHERE e.status = 'pendente' AND public.acesso_barbearia(b.id) <> 'leitura'
      AND (now() AT TIME ZONE b.fuso)::time >= time '09:00' AND (now() AT TIME ZONE b.fuso)::time < time '20:00'
  ), pegos AS (
    UPDATE public.campanha_envios e SET status = 'enviando', enviado_em = now()
    WHERE e.id IN (SELECT f.id FROM fila f WHERE f.n <= least(greatest(_por_loja, 0), 30)) AND e.status = 'pendente'
    RETURNING e.*
  )
  SELECT p.id, p.barbearia_id, b.nome, k.nome, k.whatsapp, c.texto
  FROM pegos p JOIN public.barbearias b ON b.id = p.barbearia_id JOIN public.clientes k ON k.id = p.cliente_id JOIN public.campanhas c ON c.id = p.campanha_id;
END $$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['campanhas', 'campanha_envios'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
  END LOOP;
END $$;
REVOKE ALL ON FUNCTION public._campanha_publico(uuid, text, int, text), public.campanha_reservar(int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.campanha_reservar(int) TO service_role;
REVOKE ALL ON FUNCTION public.campanha_contar(uuid, text, int, text), public.campanha_criar(uuid, text, text, text, int, text),
  public.campanha_cancelar(uuid), public.campanhas_resumo(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.campanha_contar(uuid, text, int, text), public.campanha_criar(uuid, text, text, text, int, text),
  public.campanha_cancelar(uuid), public.campanhas_resumo(uuid) TO authenticated;
