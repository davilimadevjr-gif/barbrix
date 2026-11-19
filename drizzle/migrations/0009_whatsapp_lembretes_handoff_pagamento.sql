ALTER TABLE public.whatsapp_config
  ADD COLUMN IF NOT EXISTS template_aviso text NOT NULL DEFAULT 'barbrix_lembrete_aviso',
  ADD COLUMN IF NOT EXISTS alerta_pagamento text,
  ADD COLUMN IF NOT EXISTS alerta_pagamento_em timestamptz;
GRANT SELECT (template_aviso, alerta_pagamento, alerta_pagamento_em) ON public.whatsapp_config TO authenticated;
ALTER TABLE public.lembretes ADD COLUMN IF NOT EXISTS tipo text NOT NULL DEFAULT 'confirmar';
ALTER TABLE public.lembretes DROP CONSTRAINT IF EXISTS lembretes_tipo_chk;
ALTER TABLE public.lembretes ADD CONSTRAINT lembretes_tipo_chk CHECK (tipo IN ('confirmar', 'aviso'));

CREATE OR REPLACE FUNCTION public.wa_resposta_lembrete(_barbearia_id uuid, _telefone text, _wa_contexto text, _acao text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_ag uuid; v_tipo text; v_tel text := regexp_replace(coalesce(_telefone, ''), '\D', '', 'g'); v_st text;
BEGIN
  SELECT l.agendamento_id, l.tipo INTO v_ag, v_tipo FROM public.lembretes l JOIN public.agendamentos a ON a.id = l.agendamento_id
   WHERE l.wa_message_id = _wa_contexto AND l.barbearia_id = _barbearia_id
     AND regexp_replace(a.cliente_whatsapp, '\D', '', 'g') = v_tel;
  IF v_ag IS NULL THEN RETURN jsonb_build_object('ok', false, 'codigo', 'nao_encontrado', 'erro', 'Lembrete não encontrado.'); END IF;
  IF _acao = 'confirmar' THEN
    SELECT status INTO v_st FROM public.agendamentos WHERE id = v_ag AND inicio > now();
    IF v_st IS NULL OR v_st NOT IN ('pendente', 'confirmado') THEN RETURN jsonb_build_object('ok', false, 'erro', 'Este horário não pode mais ser confirmado.'); END IF;
    UPDATE public.agendamentos SET status = 'confirmado' WHERE id = v_ag;
    RETURN jsonb_build_object('ok', true, 'acao', 'confirmado');
  ELSIF _acao = 'cancelar' THEN
    IF v_tipo = 'aviso' THEN
      RETURN jsonb_build_object('ok', false, 'codigo', 'fora_do_prazo', 'erro', 'Este lembrete não permite cancelar. Vou chamar a equipe para te ajudar.');
    END IF;
    RETURN public.ia_cancelar_agendamento(_barbearia_id, v_tel, v_ag);
  END IF;
  RETURN jsonb_build_object('ok', false, 'erro', 'Ação inválida.');
END; $$;

-- passa a conversa do telefone para a equipe (abre uma se não houver)
CREATE OR REPLACE FUNCTION public.wa_handoff(_barbearia_id uuid, _telefone text, _motivo text, _texto_cliente text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_tel text := regexp_replace(coalesce(_telefone, ''), '\D', '', 'g'); v_id uuid;
BEGIN
  SELECT id INTO v_id FROM public.conversas WHERE barbearia_id = _barbearia_id AND canal = 'whatsapp' AND telefone = v_tel
    AND status <> 'encerrada' ORDER BY ultima_msg_em DESC LIMIT 1;
  IF v_id IS NULL THEN
    INSERT INTO public.conversas (barbearia_id, canal, telefone) VALUES (_barbearia_id, 'whatsapp', v_tel) RETURNING id INTO v_id;
  END IF;
  UPDATE public.conversas SET status = 'humano', motivo_handoff = left(coalesce(_motivo, ''), 300), handoff_visto = false, ultima_msg_em = now() WHERE id = v_id;
  IF coalesce(_texto_cliente, '') <> '' THEN
    INSERT INTO public.mensagens (conversa_id, barbearia_id, papel, conteudo) VALUES (v_id, _barbearia_id, 'cliente', left(_texto_cliente, 1000));
  END IF;
  RETURN v_id;
END; $$;
REVOKE ALL ON FUNCTION public.wa_handoff(uuid, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wa_handoff(uuid, text, text, text) TO service_role;

CREATE OR REPLACE FUNCTION public.wa_salvar_preferencias(_barbearia_id uuid, _horas int[], _retencao int, _ativo boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT public.owns_barbearia(_barbearia_id) THEN RETURN jsonb_build_object('ok', false, 'erro', 'Sem acesso.'); END IF;
  IF _retencao < 7 OR _retencao > 3650 OR coalesce(array_length(_horas, 1), 0) > 2
     OR EXISTS (SELECT 1 FROM unnest(_horas) h WHERE h < 1 OR h > 72)
     OR (array_length(_horas, 1) = 2 AND _horas[1] = _horas[2]) THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'Informe até 2 lembretes, entre 1 e 72 horas, com valores diferentes.');
  END IF;
  UPDATE public.whatsapp_config SET lembrete_horas = coalesce(_horas, '{}'), retencao_dias = _retencao, ativo = _ativo, updated_at = now() WHERE barbearia_id = _barbearia_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'erro', 'Conecte o WhatsApp primeiro.'); END IF;
  RETURN jsonb_build_object('ok', true);
END; $$;