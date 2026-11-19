ALTER TABLE public.barbearias
  ADD COLUMN IF NOT EXISTS fuso text NOT NULL DEFAULT 'America/Fortaleza',
  ADD COLUMN IF NOT EXISTS max_agendamentos_abertos integer NOT NULL DEFAULT 2,
  ADD COLUMN IF NOT EXISTS limite_tentativas_hora integer NOT NULL DEFAULT 5;
ALTER TABLE public.barbearias ADD CONSTRAINT barbearias_limites_validos
  CHECK (max_agendamentos_abertos BETWEEN 1 AND 20 AND limite_tentativas_hora BETWEEN 1 AND 100);

CREATE OR REPLACE FUNCTION public.validar_fuso_barbearia()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = NEW.fuso) THEN
    RAISE EXCEPTION 'Fuso horário inválido: %', NEW.fuso;
  END IF;
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.validar_fuso_barbearia() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER barbearias_validar_fuso BEFORE INSERT OR UPDATE OF fuso ON public.barbearias
  FOR EACH ROW EXECUTE FUNCTION public.validar_fuso_barbearia();

-- Registro de tentativas (anti-abuso). Só o servidor acessa.
CREATE TABLE public.tentativas_agendamento (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  chave text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_tentativas_chave ON public.tentativas_agendamento (chave, created_at);
GRANT ALL ON public.tentativas_agendamento TO service_role;
ALTER TABLE public.tentativas_agendamento ENABLE ROW LEVEL SECURITY;

-- ===== Leitura: só o dono (e admin) lê a própria barbearia =====
DROP POLICY IF EXISTS barbearias_public_read ON public.barbearias;
CREATE POLICY barbearias_owner_read ON public.barbearias FOR SELECT TO authenticated
  USING (auth.uid() = owner_id OR public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS barbeiros_public_read ON public.barbeiros;
DROP POLICY IF EXISTS servicos_public_read ON public.servicos;
DROP POLICY IF EXISTS produtos_public_read ON public.produtos;
DROP POLICY IF EXISTS horarios_public_read ON public.horarios;
DROP POLICY IF EXISTS bloqueios_public_read ON public.bloqueios;
DROP POLICY IF EXISTS agendamentos_public_create ON public.agendamentos;
REVOKE ALL ON public.barbearias, public.barbeiros, public.servicos, public.produtos,
  public.horarios, public.bloqueios, public.agendamentos, public.clientes,
  public.push_inscricoes, public.profiles, public.user_roles FROM anon;

-- ===== Funções públicas: só o necessário =====
CREATE OR REPLACE FUNCTION public.catalogo_publico(_slug text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'barbearia', jsonb_build_object('id', b.id, 'nome', b.nome, 'slug', b.slug, 'logo', b.logo,
       'banner', b.banner, 'cor_destaque', b.cor_destaque, 'endereco', b.endereco,
       'whatsapp', b.whatsapp, 'plano', b.plano, 'fuso', b.fuso),
    'barbeiros', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', x.id, 'barbearia_id', x.barbearia_id,
       'nome', x.nome, 'foto', x.foto, 'especialidades', x.especialidades, 'avaliacao', x.avaliacao,
       'horarios', x.horarios, 'portfolio', x.portfolio) ORDER BY x.created_at)
       FROM public.barbeiros x WHERE x.barbearia_id = b.id), '[]'),
    'servicos', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', x.id, 'barbearia_id', x.barbearia_id,
       'nome', x.nome, 'categoria', x.categoria, 'duracao', x.duracao, 'preco', x.preco) ORDER BY x.created_at)
       FROM public.servicos x WHERE x.barbearia_id = b.id), '[]'),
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
$$;
REVOKE ALL ON FUNCTION public.catalogo_publico(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.catalogo_publico(text) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.slug_disponivel(_slug text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT NOT EXISTS (SELECT 1 FROM public.barbearias WHERE slug = _slug);
$$;
REVOKE ALL ON FUNCTION public.slug_disponivel(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.slug_disponivel(text) TO authenticated, service_role;

-- ===== Regra única de agenda: valida um horário =====
CREATE OR REPLACE FUNCTION public.agenda_validar_slot(_barbearia_id uuid, _barbeiro_id uuid, _data_hora text)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_fuso text; v_ts timestamp; v_min int; v_ok boolean;
BEGIN
  IF _data_hora !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$' THEN RETURN 'Data ou horário inválido.'; END IF;
  SELECT fuso INTO v_fuso FROM public.barbearias WHERE id = _barbearia_id;
  IF v_fuso IS NULL THEN RETURN 'Barbearia não encontrada.'; END IF;
  BEGIN v_ts := _data_hora::timestamp; EXCEPTION WHEN others THEN RETURN 'Data ou horário inválido.'; END;
  IF v_ts <= (now() AT TIME ZONE v_fuso) THEN RETURN 'Este horário já passou. Escolha outro.'; END IF;
  IF v_ts > (now() AT TIME ZONE v_fuso) + interval '90 days' THEN RETURN 'Escolha uma data mais próxima.'; END IF;
  v_min := extract(hour FROM v_ts)::int * 60 + extract(minute FROM v_ts)::int;
  SELECT EXISTS (
    SELECT 1 FROM public.horarios h
    WHERE h.barbearia_id = _barbearia_id AND h.ativo AND h.dia_semana = extract(dow FROM v_ts)::int
      AND v_min >= (split_part(h.inicio, ':', 1)::int * 60 + split_part(h.inicio, ':', 2)::int)
      AND v_min + greatest(5, h.intervalo) <= (split_part(h.fim, ':', 1)::int * 60 + split_part(h.fim, ':', 2)::int) + 1
      AND (v_min - (split_part(h.inicio, ':', 1)::int * 60 + split_part(h.inicio, ':', 2)::int)) % greatest(5, h.intervalo) = 0
  ) INTO v_ok;
  IF NOT v_ok THEN RETURN 'A barbearia não atende neste horário.'; END IF;
  IF EXISTS (SELECT 1 FROM public.bloqueios b WHERE b.barbearia_id = _barbearia_id
             AND b.data = left(_data_hora, 10) AND (b.hora IS NULL OR b.hora = right(_data_hora, 5))) THEN
    RETURN 'Este horário não está disponível.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.agendamentos a WHERE a.barbearia_id = _barbearia_id
             AND a.data_hora = _data_hora AND a.status <> 'cancelado'
             AND (_barbeiro_id IS NULL OR a.barbeiro_id IS NULL OR a.barbeiro_id = _barbeiro_id)) THEN
    RETURN 'Este horário já está reservado. Escolha outro.';
  END IF;
  RETURN NULL;
END; $$;
REVOKE ALL ON FUNCTION public.agenda_validar_slot(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.agenda_validar_slot(uuid, uuid, text) TO service_role;

-- ===== Agendamento público (chamado só pelo servidor) =====
CREATE OR REPLACE FUNCTION public.agendar_publico(
  _slug text, _barbeiro_id uuid, _servico_id uuid, _produto_id uuid,
  _data_hora text, _cliente text, _whatsapp text, _chave_ip text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  b public.barbearias%ROWTYPE;
  v_tel text := regexp_replace(coalesce(_whatsapp, ''), '\D', '', 'g');
  v_nome text := btrim(coalesce(_cliente, ''));
  v_preco numeric; v_prod numeric := 0; v_barbeiro uuid := _barbeiro_id;
  v_erro text; v_id uuid; v_total numeric; v_abertos int;
BEGIN
  SELECT * INTO b FROM public.barbearias WHERE slug = _slug;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'erro', 'Barbearia não encontrada.'); END IF;

  -- Limite por IP e por telefone (conta a tentativa antes de qualquer validação)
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
    RETURN jsonb_build_object('ok', false, 'erro', 'Informe seu nome.');
  END IF;
  IF length(v_tel) < 10 OR length(v_tel) > 13 THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'Informe um WhatsApp válido com DDD.');
  END IF;

  SELECT count(*) INTO v_abertos FROM public.agendamentos a
  WHERE a.barbearia_id = b.id AND regexp_replace(a.cliente_whatsapp, '\D', '', 'g') = v_tel
    AND a.status IN ('pendente', 'confirmado') AND a.data_hora > to_char(now() AT TIME ZONE b.fuso, 'YYYY-MM-DD"T"HH24:MI');
  IF v_abertos >= b.max_agendamentos_abertos THEN
    RETURN jsonb_build_object('ok', false, 'codigo', 'abertos', 'erro',
      format('Você já tem %s agendamento(s) em aberto. Fale com a barbearia para marcar mais.', v_abertos));
  END IF;

  SELECT preco INTO v_preco FROM public.servicos WHERE id = _servico_id AND barbearia_id = b.id;
  IF v_preco IS NULL THEN RETURN jsonb_build_object('ok', false, 'erro', 'Serviço inválido.'); END IF;
  IF _produto_id IS NOT NULL THEN
    SELECT greatest(0, preco - 10) INTO v_prod FROM public.produtos WHERE id = _produto_id AND barbearia_id = b.id;
    IF v_prod IS NULL THEN RETURN jsonb_build_object('ok', false, 'erro', 'Produto inválido.'); END IF;
  END IF;
  IF v_barbeiro IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.barbeiros WHERE id = v_barbeiro AND barbearia_id = b.id) THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'Barbeiro inválido.');
  END IF;

  IF v_barbeiro IS NULL THEN
    SELECT x.id INTO v_barbeiro FROM public.barbeiros x
    WHERE x.barbearia_id = b.id AND public.agenda_validar_slot(b.id, x.id, _data_hora) IS NULL
    ORDER BY x.created_at LIMIT 1;
  END IF;
  v_erro := public.agenda_validar_slot(b.id, v_barbeiro, _data_hora);
  IF v_erro IS NOT NULL THEN RETURN jsonb_build_object('ok', false, 'erro', v_erro); END IF;

  v_total := v_preco + v_prod;
  BEGIN
    INSERT INTO public.agendamentos (barbearia_id, cliente, cliente_whatsapp, barbeiro_id, servico_id,
      produto_id, data_hora, status, total, lido)
    VALUES (b.id, v_nome, v_tel, v_barbeiro, _servico_id, _produto_id, _data_hora, 'pendente', v_total, false)
    RETURNING id INTO v_id;
  EXCEPTION WHEN unique_violation THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'Este horário já está reservado. Escolha outro.');
  END;
  RETURN jsonb_build_object('ok', true, 'id', v_id, 'barbearia_id', b.id, 'barbeiro_id', v_barbeiro, 'total', v_total);
END; $$;
REVOKE ALL ON FUNCTION public.agendar_publico(text, uuid, uuid, uuid, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.agendar_publico(text, uuid, uuid, uuid, text, text, text, text) TO service_role;