CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA extensions;

ALTER TABLE public.barbearias
  ADD COLUMN IF NOT EXISTS passo_grade integer NOT NULL DEFAULT 30,
  ADD COLUMN IF NOT EXISTS antecedencia_min integer NOT NULL DEFAULT 30,
  ADD COLUMN IF NOT EXISTS antecedencia_max_dias integer NOT NULL DEFAULT 60,
  ADD COLUMN IF NOT EXISTS prazo_cancelamento_min integer NOT NULL DEFAULT 120;
ALTER TABLE public.barbearias
  ADD CONSTRAINT barbearias_passo_grade_chk CHECK (passo_grade IN (15, 30)),
  ADD CONSTRAINT barbearias_antecedencias_chk CHECK (antecedencia_min >= 0 AND antecedencia_max_dias BETWEEN 1 AND 365 AND prazo_cancelamento_min >= 0);

ALTER TABLE public.servicos ADD COLUMN IF NOT EXISTS margem_min integer NOT NULL DEFAULT 0;
ALTER TABLE public.servicos ADD CONSTRAINT servicos_tempos_chk CHECK (duracao BETWEEN 5 AND 600 AND margem_min BETWEEN 0 AND 120) NOT VALID;
COMMENT ON COLUMN public.servicos.duracao IS 'Duração do serviço em minutos (duracao_min).';

CREATE TABLE public.barbeiro_horarios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  barbeiro_id uuid NOT NULL REFERENCES public.barbeiros(id) ON DELETE CASCADE,
  dia_semana smallint NOT NULL CHECK (dia_semana BETWEEN 0 AND 6),
  inicio time NOT NULL,
  fim time NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (fim > inicio)
);
CREATE INDEX idx_barbeiro_horarios ON public.barbeiro_horarios (barbeiro_id, dia_semana);

CREATE TABLE public.folgas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  barbeiro_id uuid REFERENCES public.barbeiros(id) ON DELETE CASCADE,
  inicio timestamptz NOT NULL,
  fim timestamptz NOT NULL,
  motivo text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (fim > inicio)
);
CREATE INDEX idx_folgas ON public.folgas (barbearia_id, inicio);
COMMENT ON COLUMN public.folgas.barbeiro_id IS 'NULL = folga/bloqueio da barbearia inteira.';

CREATE TABLE public.barbeiro_servicos (
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  barbeiro_id uuid NOT NULL REFERENCES public.barbeiros(id) ON DELETE CASCADE,
  servico_id uuid NOT NULL REFERENCES public.servicos(id) ON DELETE CASCADE,
  preco numeric CHECK (preco IS NULL OR preco >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (barbeiro_id, servico_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.barbeiro_horarios, public.folgas, public.barbeiro_servicos TO authenticated;
GRANT ALL ON public.barbeiro_horarios, public.folgas, public.barbeiro_servicos TO service_role;
ALTER TABLE public.barbeiro_horarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.folgas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.barbeiro_servicos ENABLE ROW LEVEL SECURITY;
CREATE POLICY barbeiro_horarios_owner_all ON public.barbeiro_horarios FOR ALL TO authenticated USING (public.owns_barbearia(barbearia_id)) WITH CHECK (public.owns_barbearia(barbearia_id));
CREATE POLICY folgas_owner_all ON public.folgas FOR ALL TO authenticated USING (public.owns_barbearia(barbearia_id)) WITH CHECK (public.owns_barbearia(barbearia_id));
CREATE POLICY barbeiro_servicos_owner_all ON public.barbeiro_servicos FOR ALL TO authenticated USING (public.owns_barbearia(barbearia_id)) WITH CHECK (public.owns_barbearia(barbearia_id));

CREATE OR REPLACE FUNCTION public.validar_vinculo_barbearia()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.barbeiro_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.barbeiros WHERE id = NEW.barbeiro_id AND barbearia_id = NEW.barbearia_id) THEN
    RAISE EXCEPTION 'Barbeiro não pertence a esta barbearia.';
  END IF;
  IF TG_TABLE_NAME = 'barbeiro_servicos' THEN
    IF NOT EXISTS (SELECT 1 FROM public.servicos WHERE id = (to_jsonb(NEW)->>'servico_id')::uuid AND barbearia_id = NEW.barbearia_id) THEN
      RAISE EXCEPTION 'Serviço não pertence a esta barbearia.';
    END IF;
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER barbeiro_horarios_vinculo BEFORE INSERT OR UPDATE ON public.barbeiro_horarios FOR EACH ROW EXECUTE FUNCTION public.validar_vinculo_barbearia();
CREATE TRIGGER folgas_vinculo BEFORE INSERT OR UPDATE ON public.folgas FOR EACH ROW EXECUTE FUNCTION public.validar_vinculo_barbearia();
CREATE TRIGGER barbeiro_servicos_vinculo BEFORE INSERT OR UPDATE ON public.barbeiro_servicos FOR EACH ROW EXECUTE FUNCTION public.validar_vinculo_barbearia();

INSERT INTO public.barbeiro_horarios (barbearia_id, barbeiro_id, dia_semana, inicio, fim)
SELECT h.barbearia_id, x.id, h.dia_semana, h.inicio::time, h.fim::time
FROM public.horarios h JOIN public.barbeiros x ON x.barbearia_id = h.barbearia_id
WHERE h.ativo AND h.inicio ~ '^\d{2}:\d{2}$' AND h.fim ~ '^\d{2}:\d{2}$' AND h.fim::time > h.inicio::time;

INSERT INTO public.barbeiro_servicos (barbearia_id, barbeiro_id, servico_id)
SELECT x.barbearia_id, x.id, s.id FROM public.barbeiros x JOIN public.servicos s ON s.barbearia_id = x.barbearia_id
ON CONFLICT DO NOTHING;

ALTER TABLE public.agendamentos
  ADD COLUMN IF NOT EXISTS inicio timestamptz,
  ADD COLUMN IF NOT EXISTS fim timestamptz,
  ADD COLUMN IF NOT EXISTS encaixe boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.agendamentos.data_hora IS 'Legado: hora local em texto; mantida em sincronia com inicio até a Etapa B.';

UPDATE public.agendamentos a SET
  inicio = (a.data_hora::timestamp) AT TIME ZONE b.fuso,
  fim = ((a.data_hora::timestamp) AT TIME ZONE b.fuso) + make_interval(mins => COALESCE(
    (SELECT greatest(5, h.intervalo) FROM public.horarios h WHERE h.barbearia_id = a.barbearia_id
       AND h.dia_semana = extract(dow FROM a.data_hora::timestamp)::int LIMIT 1), b.passo_grade))
FROM public.barbearias b
WHERE b.id = a.barbearia_id AND a.inicio IS NULL AND a.data_hora ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$';

DO $$
DECLARE v text;
BEGIN
  SELECT string_agg(a1.id || ' x ' || a2.id || ' (' || a1.data_hora || ')', '; ') INTO v
  FROM public.agendamentos a1 JOIN public.agendamentos a2
    ON a1.barbeiro_id = a2.barbeiro_id AND a1.id < a2.id
   AND tstzrange(a1.inicio, a1.fim, '[)') && tstzrange(a2.inicio, a2.fim, '[)')
  WHERE a1.status IN ('pendente','confirmado','concluido') AND a2.status IN ('pendente','confirmado','concluido');
  IF v IS NOT NULL THEN RAISE EXCEPTION 'Conflitos existentes, restrição não aplicada: %', v; END IF;
END $$;

CREATE OR REPLACE FUNCTION public.agendamentos_sincronizar_horario()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_fuso text; v_passo int; v_dur int;
BEGIN
  SELECT fuso, passo_grade INTO v_fuso, v_passo FROM public.barbearias WHERE id = NEW.barbearia_id;
  IF TG_OP = 'INSERT' THEN
    IF NEW.inicio IS NULL AND NEW.data_hora ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$' THEN
      NEW.inicio := (NEW.data_hora::timestamp) AT TIME ZONE v_fuso;
    END IF;
  ELSE
    IF NEW.data_hora IS DISTINCT FROM OLD.data_hora AND NEW.inicio IS NOT DISTINCT FROM OLD.inicio
       AND NEW.data_hora ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$' THEN
      NEW.inicio := (NEW.data_hora::timestamp) AT TIME ZONE v_fuso;
    END IF;
    IF NEW.inicio IS DISTINCT FROM OLD.inicio AND NEW.fim IS NOT DISTINCT FROM OLD.fim AND OLD.fim IS NOT NULL THEN
      NEW.fim := NEW.inicio + (OLD.fim - OLD.inicio);
    END IF;
  END IF;
  IF NEW.inicio IS NOT NULL THEN
    NEW.data_hora := to_char(NEW.inicio AT TIME ZONE v_fuso, 'YYYY-MM-DD"T"HH24:MI');
    IF NEW.fim IS NULL THEN
      SELECT duracao + margem_min INTO v_dur FROM public.servicos WHERE id = NEW.servico_id;
      NEW.fim := NEW.inicio + make_interval(mins => COALESCE(v_dur, v_passo, 30));
    END IF;
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER agendamentos_sincronizar BEFORE INSERT OR UPDATE ON public.agendamentos
  FOR EACH ROW EXECUTE FUNCTION public.agendamentos_sincronizar_horario();

ALTER TABLE public.agendamentos ADD CONSTRAINT agendamentos_fim_chk CHECK (fim IS NULL OR fim > inicio);
ALTER TABLE public.agendamentos ADD CONSTRAINT agendamentos_sem_sobreposicao
  EXCLUDE USING gist (barbeiro_id WITH =, tstzrange(inicio, fim, '[)') WITH &&)
  WHERE (status IN ('pendente', 'confirmado', 'concluido'));
CREATE INDEX IF NOT EXISTS idx_agendamentos_inicio ON public.agendamentos (barbearia_id, inicio);

CREATE OR REPLACE FUNCTION public._horarios_livres(_barbearia_id uuid, _servico_id uuid, _barbeiro_id uuid, _data date, _ignorar uuid DEFAULT NULL)
RETURNS TABLE(horario text, inicio timestamptz, barbeiro_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  WITH b AS (SELECT id, fuso, passo_grade, antecedencia_min, antecedencia_max_dias FROM public.barbearias WHERE id = _barbearia_id),
  s AS (SELECT (duracao + margem_min) AS dur FROM public.servicos WHERE id = _servico_id AND barbearia_id = _barbearia_id),
  br AS (
    SELECT x.id, x.created_at FROM public.barbeiros x
    JOIN public.barbeiro_servicos bs ON bs.barbeiro_id = x.id AND bs.servico_id = _servico_id
    WHERE x.barbearia_id = _barbearia_id AND (_barbeiro_id IS NULL OR x.id = _barbeiro_id)
  ),
  cand AS (
    SELECT br.id AS bid, br.created_at, t::time AS hl,
      (t AT TIME ZONE b.fuso) AS ini,
      (t AT TIME ZONE b.fuso) + make_interval(mins => s.dur) AS fim
    FROM b CROSS JOIN s CROSS JOIN br
    JOIN public.barbeiro_horarios h ON h.barbeiro_id = br.id AND h.dia_semana = extract(dow FROM _data)::int
    CROSS JOIN LATERAL generate_series(_data + h.inicio, _data + h.fim - make_interval(mins => s.dur), make_interval(mins => b.passo_grade)) t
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

CREATE OR REPLACE FUNCTION public.buscar_horarios(_barbearia_id uuid, _servico_id uuid, _barbeiro_id uuid, _data date)
RETURNS TABLE(horario text, inicio timestamptz, barbeiros uuid[])
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT (public.owns_barbearia(_barbearia_id) OR coalesce(auth.role(), '') = 'service_role') THEN
    RAISE EXCEPTION 'Sem acesso a esta barbearia.';
  END IF;
  RETURN QUERY SELECT l.horario, l.inicio, array_agg(l.barbeiro_id) FROM public._horarios_livres(_barbearia_id, _servico_id, _barbeiro_id, _data) l
    GROUP BY l.horario, l.inicio ORDER BY l.inicio;
END; $$;

CREATE OR REPLACE FUNCTION public.buscar_horarios_publico(_slug text, _servico_id uuid, _barbeiro_id uuid, _data date)
RETURNS TABLE(horario text, inicio timestamptz, barbeiros uuid[])
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT l.horario, l.inicio, array_agg(l.barbeiro_id)
  FROM public.barbearias b CROSS JOIN LATERAL public._horarios_livres(b.id, _servico_id, _barbeiro_id, _data) l
  WHERE b.slug = _slug GROUP BY l.horario, l.inicio ORDER BY l.inicio;
$$;

CREATE OR REPLACE FUNCTION public.gerar_token_agendamento(_id uuid, _segredo text) RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_exp bigint; v_msg text;
BEGIN
  IF length(coalesce(_segredo, '')) < 32 THEN RAISE EXCEPTION 'Segredo inválido.'; END IF;
  SELECT floor(extract(epoch FROM inicio))::bigint INTO v_exp FROM public.agendamentos WHERE id = _id;
  IF v_exp IS NULL THEN RETURN NULL; END IF;
  v_msg := _id::text || '.' || v_exp;
  RETURN v_msg || '.' || encode(extensions.hmac(v_msg, _segredo, 'sha256'), 'hex');
END; $$;

CREATE OR REPLACE FUNCTION public._verificar_token(_token text, _segredo text) RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE p text[]; v_msg text;
BEGIN
  IF length(coalesce(_segredo, '')) < 32 THEN RETURN NULL; END IF;
  p := string_to_array(coalesce(_token, ''), '.');
  IF coalesce(array_length(p, 1), 0) <> 3 OR p[1] !~ '^[0-9a-f-]{36}$' OR p[2] !~ '^\d{1,12}$' THEN RETURN NULL; END IF;
  v_msg := p[1] || '.' || p[2];
  IF encode(extensions.hmac(v_msg, _segredo, 'sha256'), 'hex') <> p[3] THEN RETURN NULL; END IF;
  IF p[2]::bigint <= extract(epoch FROM now()) THEN RETURN NULL; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.agendamentos WHERE id = p[1]::uuid AND floor(extract(epoch FROM inicio))::bigint = p[2]::bigint) THEN RETURN NULL; END IF;
  RETURN p[1]::uuid;
END; $$;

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

CREATE OR REPLACE FUNCTION public.criar_agendamento(_slug text, _barbeiro_id uuid, _servico_id uuid, _produto_id uuid,
  _data_hora text, _cliente text, _whatsapp text, _chave_ip text, _segredo text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  b public.barbearias%ROWTYPE;
  v_tel text := regexp_replace(coalesce(_whatsapp, ''), '\D', '', 'g');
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
  IF length(v_tel) < 10 OR length(v_tel) > 13 THEN
    RETURN jsonb_build_object('ok', false, 'codigo', 'invalido', 'erro', 'Informe um WhatsApp válido com DDD.');
  END IF;
  SELECT count(*) INTO v_abertos FROM public.agendamentos a
  WHERE a.barbearia_id = b.id AND regexp_replace(a.cliente_whatsapp, '\D', '', 'g') = v_tel
    AND a.status IN ('pendente', 'confirmado') AND a.inicio > now();
  IF v_abertos >= b.max_agendamentos_abertos THEN
    RETURN jsonb_build_object('ok', false, 'codigo', 'abertos', 'erro',
      format('Você já tem %s agendamento(s) em aberto. Fale com a barbearia para marcar mais.', v_abertos));
  END IF;
  r := public._criar_agendamento(b.id, _barbeiro_id, _servico_id, _produto_id, _data_hora, v_nome, v_tel, false, 'pendente');
  IF (r->>'ok')::boolean THEN
    r := r || jsonb_build_object('token', public.gerar_token_agendamento((r->>'id')::uuid, _segredo));
  END IF;
  RETURN r;
END; $$;

CREATE OR REPLACE FUNCTION public.painel_criar_agendamento(_barbearia_id uuid, _barbeiro_id uuid, _servico_id uuid, _produto_id uuid,
  _data_hora text, _cliente text, _whatsapp text, _encaixe boolean DEFAULT false, _status text DEFAULT 'confirmado')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT public.owns_barbearia(_barbearia_id) THEN RETURN jsonb_build_object('ok', false, 'codigo', 'sem_acesso', 'erro', 'Sem acesso a esta barbearia.'); END IF;
  IF _status NOT IN ('pendente', 'confirmado') THEN RETURN jsonb_build_object('ok', false, 'codigo', 'invalido', 'erro', 'Status inválido.'); END IF;
  IF char_length(btrim(coalesce(_cliente, ''))) < 2 THEN RETURN jsonb_build_object('ok', false, 'codigo', 'invalido', 'erro', 'Informe o nome do cliente.'); END IF;
  RETURN public._criar_agendamento(_barbearia_id, _barbeiro_id, _servico_id, _produto_id, _data_hora,
    btrim(_cliente), regexp_replace(coalesce(_whatsapp, ''), '\D', '', 'g'), coalesce(_encaixe, false), _status);
END; $$;

CREATE OR REPLACE FUNCTION public._remarcar_agendamento(_id uuid, _data_hora text, _encaixe boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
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
END; $$;

CREATE OR REPLACE FUNCTION public._cliente_pode_alterar(_id uuid, _token text, _telefone text, _segredo text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE a public.agendamentos%ROWTYPE; v_prazo int; v_tel text := regexp_replace(coalesce(_telefone, ''), '\D', '', 'g');
BEGIN
  SELECT * INTO a FROM public.agendamentos WHERE id = _id;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'codigo', 'nao_encontrado', 'erro', 'Agendamento não encontrado.'); END IF;
  IF NOT ((_token IS NOT NULL AND public._verificar_token(_token, _segredo) IS NOT DISTINCT FROM _id)
       OR (length(v_tel) >= 10 AND regexp_replace(a.cliente_whatsapp, '\D', '', 'g') = v_tel)) THEN
    RETURN jsonb_build_object('ok', false, 'codigo', 'identidade', 'erro', 'Não conseguimos confirmar que este agendamento é seu.');
  END IF;
  IF a.status NOT IN ('pendente', 'confirmado') THEN
    RETURN jsonb_build_object('ok', false, 'codigo', 'invalido', 'erro', 'Este agendamento já foi cancelado ou concluído.');
  END IF;
  SELECT prazo_cancelamento_min INTO v_prazo FROM public.barbearias WHERE id = a.barbearia_id;
  IF now() > a.inicio - make_interval(mins => v_prazo) THEN
    RETURN jsonb_build_object('ok', false, 'codigo', 'fora_do_prazo', 'erro',
      format('Alterações só podem ser feitas até %s antes do horário. Fale com a barbearia pelo WhatsApp.',
        CASE WHEN v_prazo % 60 = 0 THEN (v_prazo / 60) || ' h' ELSE v_prazo || ' min' END));
  END IF;
  RETURN jsonb_build_object('ok', true);
END; $$;

CREATE OR REPLACE FUNCTION public.cancelar_agendamento(_id uuid, _token text, _telefone text, _segredo text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r jsonb;
BEGIN
  r := public._cliente_pode_alterar(_id, _token, _telefone, _segredo);
  IF NOT (r->>'ok')::boolean THEN RETURN r; END IF;
  UPDATE public.agendamentos SET status = 'cancelado' WHERE id = _id;
  RETURN jsonb_build_object('ok', true, 'id', _id);
END; $$;

CREATE OR REPLACE FUNCTION public.remarcar_agendamento(_id uuid, _token text, _telefone text, _data_hora text, _segredo text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r jsonb;
BEGIN
  r := public._cliente_pode_alterar(_id, _token, _telefone, _segredo);
  IF NOT (r->>'ok')::boolean THEN RETURN r; END IF;
  r := public._remarcar_agendamento(_id, _data_hora, false);
  IF (r->>'ok')::boolean THEN r := r || jsonb_build_object('token', public.gerar_token_agendamento(_id, _segredo)); END IF;
  RETURN r;
END; $$;

CREATE OR REPLACE FUNCTION public.painel_remarcar_agendamento(_id uuid, _data_hora text, _encaixe boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.agendamentos a WHERE a.id = _id AND public.owns_barbearia(a.barbearia_id)) THEN
    RETURN jsonb_build_object('ok', false, 'codigo', 'sem_acesso', 'erro', 'Sem acesso a este agendamento.');
  END IF;
  RETURN public._remarcar_agendamento(_id, _data_hora, coalesce(_encaixe, false));
END; $$;

CREATE OR REPLACE FUNCTION public.painel_cancelar_agendamento(_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  UPDATE public.agendamentos a SET status = 'cancelado' WHERE a.id = _id AND public.owns_barbearia(a.barbearia_id);
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'codigo', 'sem_acesso', 'erro', 'Sem acesso a este agendamento.'); END IF;
  RETURN jsonb_build_object('ok', true, 'id', _id);
END; $$;

REVOKE ALL ON FUNCTION public._horarios_livres(uuid, uuid, uuid, date, uuid), public._verificar_token(text, text),
  public.gerar_token_agendamento(uuid, text), public._criar_agendamento(uuid, uuid, uuid, uuid, text, text, text, boolean, text),
  public._remarcar_agendamento(uuid, text, boolean), public._cliente_pode_alterar(uuid, text, text, text),
  public.criar_agendamento(text, uuid, uuid, uuid, text, text, text, text, text), public.cancelar_agendamento(uuid, text, text, text),
  public.remarcar_agendamento(uuid, text, text, text, text), public.buscar_horarios(uuid, uuid, uuid, date),
  public.buscar_horarios_publico(text, uuid, uuid, date), public.painel_criar_agendamento(uuid, uuid, uuid, uuid, text, text, text, boolean, text),
  public.painel_remarcar_agendamento(uuid, text, boolean), public.painel_cancelar_agendamento(uuid),
  public.validar_vinculo_barbearia(), public.agendamentos_sincronizar_horario()
  FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.gerar_token_agendamento(uuid, text), public.criar_agendamento(text, uuid, uuid, uuid, text, text, text, text, text),
  public.cancelar_agendamento(uuid, text, text, text), public.remarcar_agendamento(uuid, text, text, text, text),
  public.buscar_horarios(uuid, uuid, uuid, date), public.buscar_horarios_publico(text, uuid, uuid, date) TO service_role;
GRANT EXECUTE ON FUNCTION public.buscar_horarios_publico(text, uuid, uuid, date) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.buscar_horarios(uuid, uuid, uuid, date), public.painel_criar_agendamento(uuid, uuid, uuid, uuid, text, text, text, boolean, text),
  public.painel_remarcar_agendamento(uuid, text, boolean), public.painel_cancelar_agendamento(uuid) TO authenticated;