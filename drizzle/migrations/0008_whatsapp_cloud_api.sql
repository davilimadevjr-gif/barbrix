CREATE TABLE public.whatsapp_config (
  barbearia_id uuid PRIMARY KEY REFERENCES public.barbearias(id) ON DELETE CASCADE,
  phone_number_id text NOT NULL UNIQUE,
  waba_id text NOT NULL,
  token_cifrado text NOT NULL,
  metodo text NOT NULL DEFAULT 'manual' CHECK (metodo IN ('manual', 'embedded_signup')),
  ativo boolean NOT NULL DEFAULT true,
  numero_exibicao text,
  verificado_em timestamptz,
  ultimo_erro text,
  lembrete_horas int[] NOT NULL DEFAULT '{24,2}',
  template_lembrete text NOT NULL DEFAULT 'barbrix_lembrete',
  template_retomada text NOT NULL DEFAULT 'barbrix_retomada',
  idioma_template text NOT NULL DEFAULT 'pt_BR',
  retencao_dias int NOT NULL DEFAULT 90 CHECK (retencao_dias BETWEEN 7 AND 3650),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT (barbearia_id, phone_number_id, waba_id, metodo, ativo, numero_exibicao, verificado_em, ultimo_erro,
  lembrete_horas, template_lembrete, template_retomada, idioma_template, retencao_dias, updated_at) ON public.whatsapp_config TO authenticated;
GRANT ALL ON public.whatsapp_config TO service_role;
ALTER TABLE public.whatsapp_config ENABLE ROW LEVEL SECURITY;
CREATE POLICY whatsapp_config_ler ON public.whatsapp_config FOR SELECT TO authenticated USING (public.owns_barbearia(barbearia_id));

CREATE TABLE public.whatsapp_eventos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chave text NOT NULL UNIQUE,
  phone_number_id text,
  barbearia_id uuid REFERENCES public.barbearias(id) ON DELETE CASCADE,
  tipo text NOT NULL,
  payload jsonb NOT NULL,
  recebido_em timestamptz NOT NULL DEFAULT now(),
  processado_em timestamptz,
  tentativas int NOT NULL DEFAULT 0,
  erro text
);
CREATE INDEX idx_wa_eventos_pend ON public.whatsapp_eventos (recebido_em) WHERE processado_em IS NULL;
GRANT ALL ON public.whatsapp_eventos TO service_role;
ALTER TABLE public.whatsapp_eventos ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.mensagens ADD COLUMN IF NOT EXISTS wa_saida_id text, ADD COLUMN IF NOT EXISTS status_entrega text,
  ADD COLUMN IF NOT EXISTS erro_envio text;
CREATE UNIQUE INDEX IF NOT EXISTS idx_mensagens_wa_saida ON public.mensagens (wa_saida_id) WHERE wa_saida_id IS NOT NULL;
ALTER TABLE public.conversas ADD COLUMN IF NOT EXISTS ultima_msg_cliente_em timestamptz;

CREATE TABLE public.lembretes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  agendamento_id uuid NOT NULL REFERENCES public.agendamentos(id) ON DELETE CASCADE,
  horas int NOT NULL,
  canal text NOT NULL,
  wa_message_id text,
  status text NOT NULL DEFAULT 'enviado',
  erro text,
  enviado_em timestamptz NOT NULL DEFAULT now(),
  UNIQUE (agendamento_id, horas)
);
CREATE INDEX idx_lembretes_wa ON public.lembretes (wa_message_id);
GRANT SELECT ON public.lembretes TO authenticated;
GRANT ALL ON public.lembretes TO service_role;
ALTER TABLE public.lembretes ENABLE ROW LEVEL SECURITY;
CREATE POLICY lembretes_ler ON public.lembretes FOR SELECT TO authenticated USING (public.owns_barbearia(barbearia_id));

-- marca a última mensagem do cliente (janela de 24 h)
CREATE OR REPLACE FUNCTION public.mensagens_janela() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.papel = 'cliente' THEN UPDATE public.conversas SET ultima_msg_cliente_em = NEW.created_at, handoff_visto = CASE WHEN status = 'humano' THEN false ELSE handoff_visto END WHERE id = NEW.conversa_id; END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_mensagens_janela AFTER INSERT ON public.mensagens FOR EACH ROW EXECUTE FUNCTION public.mensagens_janela();
UPDATE public.conversas c SET ultima_msg_cliente_em = (SELECT max(created_at) FROM public.mensagens m WHERE m.conversa_id = c.id AND m.papel = 'cliente');

-- resposta aos botões do lembrete
CREATE OR REPLACE FUNCTION public.wa_resposta_lembrete(_barbearia_id uuid, _telefone text, _wa_contexto text, _acao text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_ag uuid; v_tel text := regexp_replace(coalesce(_telefone, ''), '\D', '', 'g'); v_st text;
BEGIN
  SELECT l.agendamento_id INTO v_ag FROM public.lembretes l JOIN public.agendamentos a ON a.id = l.agendamento_id
   WHERE l.wa_message_id = _wa_contexto AND l.barbearia_id = _barbearia_id
     AND regexp_replace(a.cliente_whatsapp, '\D', '', 'g') = v_tel;
  IF v_ag IS NULL THEN RETURN jsonb_build_object('ok', false, 'erro', 'Lembrete não encontrado.'); END IF;
  IF _acao = 'confirmar' THEN
    SELECT status INTO v_st FROM public.agendamentos WHERE id = v_ag AND inicio > now();
    IF v_st IS NULL OR v_st NOT IN ('pendente', 'confirmado') THEN RETURN jsonb_build_object('ok', false, 'erro', 'Este horário não pode mais ser confirmado.'); END IF;
    UPDATE public.agendamentos SET status = 'confirmado' WHERE id = v_ag;
    RETURN jsonb_build_object('ok', true, 'acao', 'confirmado');
  ELSIF _acao = 'cancelar' THEN
    RETURN public.ia_cancelar_agendamento(_barbearia_id, v_tel, v_ag);
  END IF;
  RETURN jsonb_build_object('ok', false, 'erro', 'Ação inválida.');
END; $$;

-- retenção LGPD
CREATE OR REPLACE FUNCTION public.wa_limpar_retencao() RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE n int;
BEGIN
  DELETE FROM public.mensagens m USING public.barbearias b LEFT JOIN public.whatsapp_config w ON w.barbearia_id = b.id
   WHERE m.barbearia_id = b.id AND m.created_at < now() - make_interval(days => coalesce(w.retencao_dias, 90));
  GET DIAGNOSTICS n = ROW_COUNT;
  DELETE FROM public.whatsapp_eventos WHERE recebido_em < now() - interval '30 days';
  DELETE FROM public.conversas c WHERE NOT EXISTS (SELECT 1 FROM public.mensagens m WHERE m.conversa_id = c.id) AND c.ultima_msg_em < now() - interval '90 days';
  RETURN n;
END; $$;

DO $$ DECLARE f text; BEGIN
  FOREACH f IN ARRAY ARRAY['wa_resposta_lembrete(uuid, text, text, text)', 'wa_limpar_retencao()', 'mensagens_janela()'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO service_role', f);
  END LOOP;
END $$;

-- painel: retenção e lembretes
CREATE OR REPLACE FUNCTION public.wa_salvar_preferencias(_barbearia_id uuid, _horas int[], _retencao int, _ativo boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT public.owns_barbearia(_barbearia_id) THEN RETURN jsonb_build_object('ok', false, 'erro', 'Sem acesso.'); END IF;
  IF _retencao < 7 OR _retencao > 3650 OR coalesce(array_length(_horas, 1), 0) > 4
     OR EXISTS (SELECT 1 FROM unnest(_horas) h WHERE h < 1 OR h > 72) THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'Valores inválidos.');
  END IF;
  UPDATE public.whatsapp_config SET lembrete_horas = coalesce(_horas, '{}'), retencao_dias = _retencao, ativo = _ativo, updated_at = now() WHERE barbearia_id = _barbearia_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'erro', 'Conecte o WhatsApp primeiro.'); END IF;
  RETURN jsonb_build_object('ok', true);
END; $$;

CREATE OR REPLACE FUNCTION public.ia_metricas(_barbearia_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_fuso text; v_ini timestamptz; r jsonb;
BEGIN
  IF NOT public.owns_barbearia(_barbearia_id) THEN RETURN NULL; END IF;
  SELECT fuso INTO v_fuso FROM public.barbearias WHERE id = _barbearia_id;
  v_ini := (date_trunc('month', now() AT TIME ZONE v_fuso)) AT TIME ZONE v_fuso;
  SELECT jsonb_build_object(
    'conversas', (SELECT count(*) FROM public.conversas WHERE barbearia_id = _barbearia_id AND canal = 'whatsapp' AND created_at >= v_ini),
    'agendamentos_ia', (SELECT count(*) FROM public.agendamentos WHERE barbearia_id = _barbearia_id AND origem = 'whatsapp_ia' AND created_at >= v_ini),
    'handoffs', (SELECT count(*) FROM public.conversas WHERE barbearia_id = _barbearia_id AND canal = 'whatsapp' AND motivo_handoff IS NOT NULL AND created_at >= v_ini),
    'mensagens', (SELECT count(*) FROM public.mensagens m JOIN public.conversas c ON c.id = m.conversa_id WHERE m.barbearia_id = _barbearia_id AND c.canal = 'whatsapp' AND m.created_at >= v_ini),
    'tokens', coalesce((SELECT tokens FROM public.ia_uso_mensal WHERE barbearia_id = _barbearia_id AND mes = (now() AT TIME ZONE v_fuso)::date - (extract(day FROM now() AT TIME ZONE v_fuso)::int - 1)), 0)
  ) INTO r;
  RETURN r;
END; $$;

CREATE OR REPLACE FUNCTION public.lgpd_telefone(_barbearia_id uuid, _telefone text, _acao text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_tel text := regexp_replace(coalesce(_telefone, ''), '\D', '', 'g'); r jsonb;
BEGIN
  IF NOT public.owns_barbearia(_barbearia_id) THEN RETURN jsonb_build_object('ok', false, 'erro', 'Sem acesso.'); END IF;
  IF length(v_tel) < 10 THEN RETURN jsonb_build_object('ok', false, 'erro', 'Telefone inválido.'); END IF;
  IF _acao = 'exportar' THEN
    SELECT jsonb_build_object('ok', true, 'telefone', v_tel,
      'conversas', coalesce((SELECT jsonb_agg(jsonb_build_object('canal', c.canal, 'inicio', c.created_at, 'mensagens',
          (SELECT jsonb_agg(jsonb_build_object('papel', m.papel, 'texto', m.conteudo, 'em', m.created_at) ORDER BY m.created_at) FROM public.mensagens m WHERE m.conversa_id = c.id)))
        FROM public.conversas c WHERE c.barbearia_id = _barbearia_id AND c.telefone = v_tel), '[]'),
      'agendamentos', coalesce((SELECT jsonb_agg(jsonb_build_object('cliente', a.cliente, 'inicio', a.data_hora, 'status', a.status, 'total', a.total))
        FROM public.agendamentos a WHERE a.barbearia_id = _barbearia_id AND regexp_replace(a.cliente_whatsapp, '\D', '', 'g') = v_tel), '[]')) INTO r;
    RETURN r;
  ELSIF _acao = 'excluir' THEN
    DELETE FROM public.conversas WHERE barbearia_id = _barbearia_id AND telefone = v_tel;
    UPDATE public.agendamentos SET cliente = 'Dados removidos', cliente_whatsapp = '' WHERE barbearia_id = _barbearia_id AND regexp_replace(cliente_whatsapp, '\D', '', 'g') = v_tel;
    DELETE FROM public.clientes WHERE barbearia_id = _barbearia_id AND regexp_replace(coalesce(whatsapp, ''), '\D', '', 'g') = v_tel;
    RETURN jsonb_build_object('ok', true);
  END IF;
  RETURN jsonb_build_object('ok', false, 'erro', 'Ação inválida.');
END; $$;

REVOKE ALL ON FUNCTION public.wa_salvar_preferencias(uuid, int[], int, boolean), public.ia_metricas(uuid), public.lgpd_telefone(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wa_salvar_preferencias(uuid, int[], int, boolean), public.ia_metricas(uuid), public.lgpd_telefone(uuid, text, text) TO authenticated;