-- Atendente IA: configuração, conversas, mensagens, auditoria e cota mensal
ALTER TABLE public.agendamentos ADD COLUMN IF NOT EXISTS origem text;

CREATE TABLE public.ia_config (
  barbearia_id uuid PRIMARY KEY REFERENCES public.barbearias(id) ON DELETE CASCADE,
  ativo boolean NOT NULL DEFAULT false,
  nome_atendente text NOT NULL DEFAULT 'Bia',
  tom text NOT NULL DEFAULT 'descontraído',
  saudacao text NOT NULL DEFAULT 'Olá! Sou a atendente virtual da barbearia. Posso marcar seu horário?',
  regras_extras text NOT NULL DEFAULT '',
  mensagem_handoff text NOT NULL DEFAULT 'Vou chamar alguém da equipe para te ajudar. Já já te respondem por aqui!',
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.ia_config TO authenticated;
GRANT ALL ON public.ia_config TO service_role;
ALTER TABLE public.ia_config ENABLE ROW LEVEL SECURITY;
CREATE POLICY ia_config_ler ON public.ia_config FOR SELECT TO authenticated USING (public.owns_barbearia(barbearia_id));

CREATE TABLE public.conversas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  canal text NOT NULL CHECK (canal IN ('whatsapp', 'simulador')),
  telefone text NOT NULL,
  status text NOT NULL DEFAULT 'ia' CHECK (status IN ('ia', 'humano', 'encerrada')),
  motivo_handoff text,
  handoff_visto boolean NOT NULL DEFAULT true,
  erros_seguidos int NOT NULL DEFAULT 0,
  ultima_msg_em timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_conversas_tel ON public.conversas (barbearia_id, canal, telefone, ultima_msg_em DESC);
GRANT SELECT ON public.conversas TO authenticated;
GRANT ALL ON public.conversas TO service_role;
ALTER TABLE public.conversas ENABLE ROW LEVEL SECURITY;
CREATE POLICY conversas_ler ON public.conversas FOR SELECT TO authenticated USING (public.owns_barbearia(barbearia_id));

CREATE TABLE public.mensagens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversa_id uuid NOT NULL REFERENCES public.conversas(id) ON DELETE CASCADE,
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  wa_message_id text UNIQUE,
  papel text NOT NULL CHECK (papel IN ('cliente', 'ia', 'humano', 'sistema')),
  conteudo text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_mensagens_conversa ON public.mensagens (conversa_id, created_at);
GRANT SELECT ON public.mensagens TO authenticated;
GRANT ALL ON public.mensagens TO service_role;
ALTER TABLE public.mensagens ENABLE ROW LEVEL SECURITY;
CREATE POLICY mensagens_ler ON public.mensagens FOR SELECT TO authenticated USING (public.owns_barbearia(barbearia_id));

CREATE TABLE public.ia_chamadas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversa_id uuid REFERENCES public.conversas(id) ON DELETE CASCADE,
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  tipo text NOT NULL,
  nome text NOT NULL,
  entrada jsonb,
  saida jsonb,
  ok boolean NOT NULL DEFAULT true,
  tokens_entrada int NOT NULL DEFAULT 0,
  tokens_saida int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_ia_chamadas ON public.ia_chamadas (barbearia_id, created_at);
GRANT SELECT ON public.ia_chamadas TO authenticated;
GRANT ALL ON public.ia_chamadas TO service_role;
ALTER TABLE public.ia_chamadas ENABLE ROW LEVEL SECURITY;
CREATE POLICY ia_chamadas_ler ON public.ia_chamadas FOR SELECT TO authenticated USING (public.owns_barbearia(barbearia_id));

CREATE TABLE public.ia_uso_mensal (
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  mes date NOT NULL,
  conversas int NOT NULL DEFAULT 0,
  tokens int NOT NULL DEFAULT 0,
  cota_avisada boolean NOT NULL DEFAULT false,
  PRIMARY KEY (barbearia_id, mes)
);
GRANT SELECT ON public.ia_uso_mensal TO authenticated;
GRANT ALL ON public.ia_uso_mensal TO service_role;
ALTER TABLE public.ia_uso_mensal ENABLE ROW LEVEL SECURITY;
CREATE POLICY ia_uso_ler ON public.ia_uso_mensal FOR SELECT TO authenticated USING (public.owns_barbearia(barbearia_id));

CREATE OR REPLACE FUNCTION public.ia_salvar_config(_barbearia_id uuid, _ativo boolean, _nome text, _tom text,
  _saudacao text, _regras text, _handoff text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT public.owns_barbearia(_barbearia_id) THEN RETURN jsonb_build_object('ok', false, 'erro', 'Sem acesso a esta barbearia.'); END IF;
  IF public.acesso_barbearia(_barbearia_id) = 'leitura' THEN RETURN jsonb_build_object('ok', false, 'erro', 'Assinatura inativa: painel em modo leitura.'); END IF;
  IF _ativo AND NOT public.recurso_liberado(_barbearia_id, 'atendente_ia') THEN RETURN jsonb_build_object('ok', false, 'erro', 'Seu plano não inclui o Atendente IA.'); END IF;
  IF char_length(btrim(coalesce(_nome, ''))) NOT BETWEEN 2 AND 40 OR char_length(coalesce(_tom, '')) > 40
     OR char_length(coalesce(_saudacao, '')) > 500 OR char_length(coalesce(_regras, '')) > 4000 OR char_length(coalesce(_handoff, '')) > 500 THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'Revise os tamanhos dos campos.');
  END IF;
  INSERT INTO public.ia_config (barbearia_id, ativo, nome_atendente, tom, saudacao, regras_extras, mensagem_handoff, updated_at)
  VALUES (_barbearia_id, _ativo, btrim(_nome), coalesce(nullif(btrim(_tom), ''), 'descontraído'), coalesce(_saudacao, ''), coalesce(_regras, ''), coalesce(_handoff, ''), now())
  ON CONFLICT (barbearia_id) DO UPDATE SET ativo = EXCLUDED.ativo, nome_atendente = EXCLUDED.nome_atendente, tom = EXCLUDED.tom,
    saudacao = EXCLUDED.saudacao, regras_extras = EXCLUDED.regras_extras, mensagem_handoff = EXCLUDED.mensagem_handoff, updated_at = now();
  RETURN jsonb_build_object('ok', true);
END; $$;
REVOKE ALL ON FUNCTION public.ia_salvar_config(uuid, boolean, text, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ia_salvar_config(uuid, boolean, text, text, text, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.ia_painel_conversa(_id uuid, _acao text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_b uuid;
BEGIN
  SELECT barbearia_id INTO v_b FROM public.conversas WHERE id = _id;
  IF v_b IS NULL OR NOT public.owns_barbearia(v_b) THEN RETURN jsonb_build_object('ok', false, 'erro', 'Sem acesso.'); END IF;
  IF _acao = 'encerrar' THEN UPDATE public.conversas SET status = 'encerrada', handoff_visto = true WHERE id = _id;
  ELSIF _acao = 'devolver_ia' THEN UPDATE public.conversas SET status = 'ia', erros_seguidos = 0, handoff_visto = true WHERE id = _id;
  ELSIF _acao = 'visto' THEN UPDATE public.conversas SET handoff_visto = true WHERE id = _id;
  ELSE RETURN jsonb_build_object('ok', false, 'erro', 'Ação inválida.'); END IF;
  RETURN jsonb_build_object('ok', true);
END; $$;
REVOKE ALL ON FUNCTION public.ia_painel_conversa(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ia_painel_conversa(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.ia_iniciar_turno(_barbearia_id uuid, _canal text, _telefone text, _texto text, _wa_id text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_tel text := regexp_replace(coalesce(_telefone, ''), '\D', '', 'g');
  v_cfg public.ia_config%ROWTYPE; v_conv public.conversas%ROWTYPE; v_lim public.planos_limites%ROWTYPE;
  v_fuso text; v_mes date; v_uso int; v_recentes int; v_nova boolean := false;
BEGIN
  IF length(v_tel) < 10 OR length(v_tel) > 13 THEN RETURN jsonb_build_object('ok', false, 'codigo', 'invalido', 'erro', 'Telefone inválido.'); END IF;
  IF char_length(coalesce(_texto, '')) = 0 OR char_length(_texto) > 1000 THEN
    RETURN jsonb_build_object('ok', false, 'codigo', 'tamanho', 'erro', 'Mensagem vazia ou com mais de 1000 caracteres.');
  END IF;
  IF _wa_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.mensagens WHERE wa_message_id = _wa_id) THEN
    RETURN jsonb_build_object('ok', false, 'codigo', 'duplicada', 'erro', 'Mensagem já processada.');
  END IF;
  SELECT * INTO v_cfg FROM public.ia_config WHERE barbearia_id = _barbearia_id;
  IF NOT FOUND OR NOT v_cfg.ativo THEN RETURN jsonb_build_object('ok', false, 'codigo', 'desativado', 'erro', 'O Atendente IA está desativado.'); END IF;
  IF public.acesso_barbearia(_barbearia_id) = 'leitura' OR NOT public.recurso_liberado(_barbearia_id, 'atendente_ia') THEN
    RETURN jsonb_build_object('ok', false, 'codigo', 'plano', 'erro', 'Atendente IA indisponível no plano atual.');
  END IF;
  SELECT fuso INTO v_fuso FROM public.barbearias WHERE id = _barbearia_id;
  v_mes := date_trunc('month', now() AT TIME ZONE v_fuso)::date;

  SELECT count(*) INTO v_recentes FROM public.mensagens m JOIN public.conversas c ON c.id = m.conversa_id
  WHERE c.barbearia_id = _barbearia_id AND c.telefone = v_tel AND m.papel = 'cliente' AND m.created_at > now() - interval '10 minutes';
  IF v_recentes >= 20 THEN RETURN jsonb_build_object('ok', false, 'codigo', 'limite', 'erro', 'Muitas mensagens em pouco tempo. Aguarde alguns minutos.'); END IF;

  SELECT * INTO v_conv FROM public.conversas WHERE barbearia_id = _barbearia_id AND canal = _canal AND telefone = v_tel
    AND status <> 'encerrada' AND ultima_msg_em > now() - interval '24 hours'
  ORDER BY ultima_msg_em DESC LIMIT 1 FOR UPDATE;
  IF NOT FOUND THEN
    v_lim := public.limites_barbearia(_barbearia_id);
    SELECT conversas INTO v_uso FROM public.ia_uso_mensal WHERE barbearia_id = _barbearia_id AND mes = v_mes;
    IF coalesce(v_uso, 0) >= coalesce(v_lim.ia_conversas_mes, 0) THEN
      INSERT INTO public.ia_uso_mensal (barbearia_id, mes) VALUES (_barbearia_id, v_mes) ON CONFLICT DO NOTHING;
      UPDATE public.ia_uso_mensal SET cota_avisada = true WHERE barbearia_id = _barbearia_id AND mes = v_mes AND NOT cota_avisada;
      RETURN jsonb_build_object('ok', false, 'codigo', 'cota', 'erro', 'Cota mensal de conversas do Atendente IA esgotada.',
        'avisar_dono', FOUND, 'handoff', v_cfg.mensagem_handoff);
    END IF;
    UPDATE public.conversas SET status = 'encerrada' WHERE barbearia_id = _barbearia_id AND canal = _canal AND telefone = v_tel AND status <> 'encerrada';
    INSERT INTO public.conversas (barbearia_id, canal, telefone) VALUES (_barbearia_id, _canal, v_tel) RETURNING * INTO v_conv;
    INSERT INTO public.ia_uso_mensal (barbearia_id, mes, conversas) VALUES (_barbearia_id, v_mes, 1)
      ON CONFLICT (barbearia_id, mes) DO UPDATE SET conversas = public.ia_uso_mensal.conversas + 1;
    v_nova := true;
  END IF;
  INSERT INTO public.mensagens (conversa_id, barbearia_id, wa_message_id, papel, conteudo) VALUES (v_conv.id, _barbearia_id, _wa_id, 'cliente', _texto);
  UPDATE public.conversas SET ultima_msg_em = now() WHERE id = v_conv.id;
  RETURN jsonb_build_object('ok', true, 'conversa_id', v_conv.id, 'status', v_conv.status, 'nova', v_nova, 'telefone', v_tel);
END; $$;

CREATE OR REPLACE FUNCTION public.ia_registrar_resposta(_conversa_id uuid, _papel text, _texto text, _tokens int) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_b uuid; v_fuso text;
BEGIN
  SELECT c.barbearia_id, b.fuso INTO v_b, v_fuso FROM public.conversas c JOIN public.barbearias b ON b.id = c.barbearia_id WHERE c.id = _conversa_id;
  IF v_b IS NULL THEN RETURN; END IF;
  IF coalesce(_texto, '') <> '' THEN
    INSERT INTO public.mensagens (conversa_id, barbearia_id, papel, conteudo) VALUES (_conversa_id, v_b, _papel, left(_texto, 4000));
  END IF;
  UPDATE public.conversas SET ultima_msg_em = now() WHERE id = _conversa_id;
  INSERT INTO public.ia_uso_mensal (barbearia_id, mes, tokens) VALUES (v_b, date_trunc('month', now() AT TIME ZONE v_fuso)::date, coalesce(_tokens, 0))
    ON CONFLICT (barbearia_id, mes) DO UPDATE SET tokens = public.ia_uso_mensal.tokens + coalesce(_tokens, 0);
END; $$;

CREATE OR REPLACE FUNCTION public.ia_chamar_humano(_conversa_id uuid, _motivo text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  UPDATE public.conversas SET status = 'humano', motivo_handoff = left(coalesce(_motivo, ''), 300), handoff_visto = false WHERE id = _conversa_id;
  RETURN jsonb_build_object('ok', true);
END; $$;

CREATE OR REPLACE FUNCTION public.ia_meus_agendamentos(_barbearia_id uuid, _telefone text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object('agendamento_id', a.id, 'inicio', to_char(a.inicio AT TIME ZONE b.fuso, 'YYYY-MM-DD"T"HH24:MI'),
    'servico', s.nome, 'barbeiro', br.nome, 'status', a.status, 'total', a.total) ORDER BY a.inicio), '[]'::jsonb)
  FROM public.agendamentos a JOIN public.barbearias b ON b.id = a.barbearia_id
  LEFT JOIN public.servicos s ON s.id = a.servico_id LEFT JOIN public.barbeiros br ON br.id = a.barbeiro_id
  WHERE a.barbearia_id = _barbearia_id AND regexp_replace(a.cliente_whatsapp, '\D', '', 'g') = regexp_replace(_telefone, '\D', '', 'g')
    AND a.status IN ('pendente', 'confirmado') AND a.inicio > now();
$$;

CREATE OR REPLACE FUNCTION public.ia_criar_agendamento(_barbearia_id uuid, _telefone text, _servico_id uuid, _barbeiro_id uuid,
  _data_hora text, _nome text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_tel text := regexp_replace(coalesce(_telefone, ''), '\D', '', 'g'); v_nome text := btrim(coalesce(_nome, ''));
  v_max int; v_abertos int; r jsonb;
BEGIN
  IF char_length(v_nome) < 2 OR char_length(v_nome) > 120 THEN RETURN jsonb_build_object('ok', false, 'codigo', 'invalido', 'erro', 'Nome do cliente ausente.'); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.servicos WHERE id = _servico_id AND barbearia_id = _barbearia_id) THEN
    RETURN jsonb_build_object('ok', false, 'codigo', 'invalido', 'erro', 'Serviço inválido.');
  END IF;
  IF _barbeiro_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.barbeiros WHERE id = _barbeiro_id AND barbearia_id = _barbearia_id AND ativo) THEN
    RETURN jsonb_build_object('ok', false, 'codigo', 'invalido', 'erro', 'Barbeiro inválido.');
  END IF;
  SELECT max_agendamentos_abertos INTO v_max FROM public.barbearias WHERE id = _barbearia_id;
  SELECT count(*) INTO v_abertos FROM public.agendamentos a WHERE a.barbearia_id = _barbearia_id
    AND regexp_replace(a.cliente_whatsapp, '\D', '', 'g') = v_tel AND a.status IN ('pendente', 'confirmado') AND a.inicio > now();
  IF v_abertos >= v_max THEN RETURN jsonb_build_object('ok', false, 'codigo', 'abertos', 'erro', format('Cliente já tem %s agendamento(s) em aberto.', v_abertos)); END IF;
  r := public._criar_agendamento(_barbearia_id, _barbeiro_id, _servico_id, NULL, _data_hora, v_nome, v_tel, false, 'pendente');
  IF (r->>'ok')::boolean THEN
    UPDATE public.agendamentos SET origem = 'whatsapp_ia' WHERE id = (r->>'id')::uuid;
    r := r || (SELECT jsonb_build_object('servico', s.nome, 'barbeiro', br.nome, 'inicio_local', _data_hora)
      FROM public.agendamentos a JOIN public.servicos s ON s.id = a.servico_id LEFT JOIN public.barbeiros br ON br.id = a.barbeiro_id WHERE a.id = (r->>'id')::uuid);
  END IF;
  RETURN r;
END; $$;

CREATE OR REPLACE FUNCTION public.ia_cancelar_agendamento(_barbearia_id uuid, _telefone text, _id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.agendamentos WHERE id = _id AND barbearia_id = _barbearia_id) THEN
    RETURN jsonb_build_object('ok', false, 'codigo', 'nao_encontrado', 'erro', 'Agendamento não encontrado.');
  END IF;
  RETURN public.cancelar_agendamento(_id, NULL, _telefone, NULL);
END; $$;

CREATE OR REPLACE FUNCTION public.ia_remarcar_agendamento(_barbearia_id uuid, _telefone text, _id uuid, _data_hora text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r jsonb;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.agendamentos WHERE id = _id AND barbearia_id = _barbearia_id) THEN
    RETURN jsonb_build_object('ok', false, 'codigo', 'nao_encontrado', 'erro', 'Agendamento não encontrado.');
  END IF;
  r := public._cliente_pode_alterar(_id, NULL, _telefone, NULL);
  IF NOT (r->>'ok')::boolean THEN RETURN r; END IF;
  RETURN public._remarcar_agendamento(_id, _data_hora, false);
END; $$;

DO $$ DECLARE f text; BEGIN
  FOREACH f IN ARRAY ARRAY[
    'ia_iniciar_turno(uuid, text, text, text, text)', 'ia_registrar_resposta(uuid, text, text, int)', 'ia_chamar_humano(uuid, text)',
    'ia_meus_agendamentos(uuid, text)', 'ia_criar_agendamento(uuid, text, uuid, uuid, text, text)',
    'ia_cancelar_agendamento(uuid, text, uuid)', 'ia_remarcar_agendamento(uuid, text, uuid, text)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO service_role', f);
  END LOOP;
END $$;