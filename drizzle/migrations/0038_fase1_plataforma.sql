-- Fase 1: fecha funções abertas, histórico de agendamentos, ficha do cliente e indicadores.

-- 1) Funções só do servidor: no Supabase, função nova nasce executável por qualquer logado.
REVOKE ALL ON FUNCTION public.automacoes_candidatos(integer), public.cliente_optout(uuid, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.automacoes_candidatos(integer), public.cliente_optout(uuid, text, boolean) TO service_role;

-- 2) Horário remarcado volta a receber lembrete.
CREATE FUNCTION public.agendamentos_rearmar_lembretes() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  DELETE FROM public.lembretes WHERE agendamento_id = NEW.id;
  RETURN NEW;
END; $$;
CREATE TRIGGER agendamentos_rearmar_lembretes AFTER UPDATE ON public.agendamentos
  FOR EACH ROW WHEN (OLD.inicio IS DISTINCT FROM NEW.inicio) EXECUTE FUNCTION public.agendamentos_rearmar_lembretes();

-- 3) Histórico de alterações (só leitura para o dono; quem grava é o gatilho).
CREATE TABLE public.agendamento_historico (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  agendamento_id uuid NOT NULL REFERENCES public.agendamentos(id) ON DELETE CASCADE,
  acao text NOT NULL CHECK (acao IN ('criado', 'alterado')),
  mudancas jsonb NOT NULL DEFAULT '{}',
  autor uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX agendamento_historico_ag_idx ON public.agendamento_historico (agendamento_id, id);
CREATE INDEX agendamento_historico_loja_idx ON public.agendamento_historico (barbearia_id, created_at DESC);
REVOKE ALL ON public.agendamento_historico FROM anon, authenticated;
GRANT SELECT ON public.agendamento_historico TO authenticated;
GRANT ALL ON public.agendamento_historico TO service_role;
ALTER TABLE public.agendamento_historico ENABLE ROW LEVEL SECURITY;
CREATE POLICY agendamento_historico_ler ON public.agendamento_historico FOR SELECT TO authenticated
  USING (public.owns_barbearia(barbearia_id));

CREATE FUNCTION public.agendamentos_registrar_historico() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE m jsonb := '{}'; campo text; antes jsonb; depois jsonb := to_jsonb(NEW);
BEGIN
  IF TG_OP = 'UPDATE' THEN antes := to_jsonb(OLD); END IF;
  FOREACH campo IN ARRAY ARRAY['status', 'inicio', 'barbeiro_id', 'servico_id', 'total', 'forma_pagamento'] LOOP
    IF TG_OP = 'INSERT' THEN m := m || jsonb_build_object(campo, depois -> campo);
    ELSIF antes -> campo IS DISTINCT FROM depois -> campo THEN
      m := m || jsonb_build_object(campo, jsonb_build_array(antes -> campo, depois -> campo));
    END IF;
  END LOOP;
  IF m <> '{}' THEN
    INSERT INTO public.agendamento_historico (barbearia_id, agendamento_id, acao, mudancas, autor)
    VALUES (NEW.barbearia_id, NEW.id, CASE WHEN TG_OP = 'INSERT' THEN 'criado' ELSE 'alterado' END, m, auth.uid());
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER agendamentos_historico AFTER INSERT OR UPDATE ON public.agendamentos
  FOR EACH ROW EXECUTE FUNCTION public.agendamentos_registrar_historico();
REVOKE ALL ON FUNCTION public.agendamentos_rearmar_lembretes(), public.agendamentos_registrar_historico() FROM PUBLIC, anon, authenticated;

-- 4) Ficha do cliente e nota interna do agendamento (antes ficava só no aparelho).
ALTER TABLE public.clientes
  ADD COLUMN observacoes text NOT NULL DEFAULT '' CHECK (char_length(observacoes) <= 4000),
  ADD COLUMN tags text[] NOT NULL DEFAULT '{}' CHECK (cardinality(tags) <= 20),
  ADD COLUMN bloqueado_online boolean NOT NULL DEFAULT false;
ALTER TABLE public.agendamentos
  ADD COLUMN nota_interna text NOT NULL DEFAULT '' CHECK (char_length(nota_interna) <= 2000);

CREATE FUNCTION public.painel_salvar_nota(_id uuid, _nota text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.agendamentos a SET nota_interna = left(coalesce(_nota, ''), 2000)
  WHERE a.id = _id AND public.owns_barbearia(a.barbearia_id);
  RETURN FOUND;
END; $$;
REVOKE ALL ON FUNCTION public.painel_salvar_nota(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.painel_salvar_nota(uuid, text) TO authenticated, service_role;

CREATE FUNCTION public.cliente_bloqueado(_barbearia_id uuid, _telefone text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.telefone_valido(_telefone) AND EXISTS (SELECT 1 FROM public.clientes
    WHERE barbearia_id = _barbearia_id AND bloqueado_online AND whatsapp = public.telefone_canonico(_telefone));
$$;
REVOKE ALL ON FUNCTION public.cliente_bloqueado(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cliente_bloqueado(uuid, text) TO service_role;

-- 5) Clientes novos, recorrentes e valores a receber no período (só o dono).
CREATE FUNCTION public.indicadores_clientes(_barbearia_id uuid, _inicio date, _fim date) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_fuso text; r jsonb;
BEGIN
  IF NOT public.owns_barbearia(_barbearia_id) THEN RETURN NULL; END IF;
  IF _fim < _inicio OR _fim - _inicio > 400 THEN RAISE EXCEPTION 'Período inválido.'; END IF;
  SELECT fuso INTO v_fuso FROM public.barbearias WHERE id = _barbearia_id;
  WITH c AS (
    SELECT coalesce(nullif(public.telefone_canonico(cliente_whatsapp), ''), lower(cliente)) chave,
      (inicio AT TIME ZONE v_fuso)::date dia, total, forma_pagamento
    FROM public.agendamentos
    WHERE barbearia_id = _barbearia_id AND status = 'concluido' AND inicio IS NOT NULL
  ), p AS (SELECT * FROM c WHERE dia BETWEEN _inicio AND _fim),
  primeira AS (SELECT chave, min(dia) dia FROM c GROUP BY chave)
  SELECT jsonb_build_object(
    'novos', count(DISTINCT p.chave) FILTER (WHERE primeira.dia >= _inicio),
    'recorrentes', count(DISTINCT p.chave) FILTER (WHERE primeira.dia < _inicio),
    'a_receber', coalesce(sum(p.total) FILTER (WHERE p.forma_pagamento IS NULL), 0),
    'a_receber_qtd', count(*) FILTER (WHERE p.forma_pagamento IS NULL))
  INTO r FROM p JOIN primeira USING (chave);
  RETURN r;
END; $$;
REVOKE ALL ON FUNCTION public.indicadores_clientes(uuid, date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.indicadores_clientes(uuid, date, date) TO authenticated, service_role;

-- 6) Cliente bloqueado não reserva sozinho (site ou atendente). A equipe continua podendo marcar.
CREATE OR REPLACE FUNCTION public.criar_agendamento(_slug text, _barbeiro_id uuid, _servico_id uuid, _produto_id uuid, _data_hora text, _cliente text, _whatsapp text, _chave_ip text, _segredo text)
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
  r := public._criar_agendamento(b.id, _barbeiro_id, _servico_id, _produto_id, _data_hora, v_nome, v_tel, false, 'pendente');
  IF (r->>'ok')::boolean THEN
    r := r || jsonb_build_object('token', public.gerar_token_agendamento((r->>'id')::uuid, _segredo));
  END IF;
  RETURN r;
END; $function$;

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
  r := public._criar_agendamento(_barbearia_id, _barbeiro_id, _servico_id, NULL, _data_hora, v_nome, v_tel, false, 'pendente');
  IF (r->>'ok')::boolean THEN
    UPDATE public.agendamentos SET origem = 'whatsapp_ia' WHERE id = (r->>'id')::uuid;
    r := r || (SELECT jsonb_build_object('servico', s.nome, 'barbeiro', br.nome, 'inicio_local', _data_hora)
      FROM public.agendamentos a JOIN public.servicos s ON s.id = a.servico_id LEFT JOIN public.barbeiros br ON br.id = a.barbeiro_id WHERE a.id = (r->>'id')::uuid);
  END IF;
  RETURN r;
END; $function$;
