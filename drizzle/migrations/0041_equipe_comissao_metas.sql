-- Fase 4: acesso do profissional com permissões, comissão por serviço e metas.
-- O profissional não ganha acesso a nenhuma tabela: tudo passa pelas funções abaixo.

ALTER TABLE public.barbeiros ADD CONSTRAINT barbeiros_id_loja_uniq UNIQUE (id, barbearia_id);

-- ---------- Acesso da equipe ----------
CREATE TABLE public.equipe_acessos (
  barbeiro_id uuid PRIMARY KEY,
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  convite_hash text UNIQUE,
  convite_expira timestamptz,
  aceito_em timestamptz,
  ver_agenda_equipe boolean NOT NULL DEFAULT false,
  ver_contato_cliente boolean NOT NULL DEFAULT false,
  alterar_status boolean NOT NULL DEFAULT true,
  ver_ganhos boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (barbeiro_id, barbearia_id) REFERENCES public.barbeiros (id, barbearia_id) ON DELETE CASCADE,
  UNIQUE (barbearia_id, user_id)
);
CREATE INDEX equipe_acessos_user_idx ON public.equipe_acessos (user_id);
REVOKE ALL ON public.equipe_acessos FROM anon, authenticated;
GRANT SELECT (barbeiro_id, barbearia_id, convite_expira, aceito_em, ver_agenda_equipe, ver_contato_cliente, alterar_status, ver_ganhos)
  ON public.equipe_acessos TO authenticated;
GRANT ALL ON public.equipe_acessos TO service_role;
ALTER TABLE public.equipe_acessos ENABLE ROW LEVEL SECURITY;
CREATE POLICY equipe_acessos_dono ON public.equipe_acessos FOR SELECT TO authenticated
  USING ((select public.owns_barbearia(barbearia_id)));
-- Sem assinatura ativa não se convida nem altera; remover acesso continua liberado.
CREATE TRIGGER equipe_acessos_exigir_assinatura BEFORE INSERT OR UPDATE ON public.equipe_acessos
  FOR EACH ROW EXECUTE FUNCTION public.exigir_assinatura_ativa();

-- `barbeiros.user_id` é o que libera os relatórios de ganhos já existentes.
CREATE FUNCTION public._equipe_sincronizar() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_antes text := coalesce(current_setting('barbrix.sistema', true), '');
BEGIN
  PERFORM set_config('barbrix.sistema', '1', true);
  IF TG_OP = 'DELETE' THEN
    UPDATE public.barbeiros SET user_id = NULL WHERE id = OLD.barbeiro_id;
  ELSE
    UPDATE public.barbeiros SET user_id = CASE WHEN NEW.ver_ganhos AND NEW.aceito_em IS NOT NULL THEN NEW.user_id END
    WHERE id = NEW.barbeiro_id;
  END IF;
  PERFORM set_config('barbrix.sistema', v_antes, true);
  RETURN NULL;
END $$;
CREATE TRIGGER equipe_acessos_sincronizar AFTER INSERT OR UPDATE OR DELETE ON public.equipe_acessos
  FOR EACH ROW EXECUTE FUNCTION public._equipe_sincronizar();

-- Gera um link novo; o acesso anterior daquele profissional deixa de valer. Só o hash é guardado.
CREATE FUNCTION public.equipe_convidar(_barbeiro_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_loja uuid; v_codigo text := encode(extensions.gen_random_bytes(24), 'hex');
BEGIN
  SELECT barbearia_id INTO v_loja FROM public.barbeiros WHERE id = _barbeiro_id AND ativo;
  IF v_loja IS NULL OR NOT public.owns_barbearia(v_loja) THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'Só o dono pode convidar um profissional ativo.');
  END IF;
  INSERT INTO public.equipe_acessos (barbeiro_id, barbearia_id, convite_hash, convite_expira)
  VALUES (_barbeiro_id, v_loja, encode(extensions.digest(v_codigo, 'sha256'), 'hex'), now() + interval '7 days')
  ON CONFLICT (barbeiro_id) DO UPDATE SET user_id = NULL, aceito_em = NULL, convite_hash = excluded.convite_hash, convite_expira = excluded.convite_expira;
  RETURN jsonb_build_object('ok', true, 'codigo', v_codigo);
END $$;

CREATE FUNCTION public.equipe_permissoes(_barbeiro_id uuid, _ver_agenda boolean, _ver_contato boolean, _alterar_status boolean, _ver_ganhos boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.equipe_acessos SET ver_agenda_equipe = _ver_agenda, ver_contato_cliente = _ver_contato,
    alterar_status = _alterar_status, ver_ganhos = _ver_ganhos
  WHERE barbeiro_id = _barbeiro_id AND public.owns_barbearia(barbearia_id);
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'erro', 'Sem acesso a este profissional.'); END IF;
  RETURN jsonb_build_object('ok', true);
END $$;

CREATE FUNCTION public.equipe_remover(_barbeiro_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  DELETE FROM public.equipe_acessos WHERE barbeiro_id = _barbeiro_id AND public.owns_barbearia(barbearia_id);
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'erro', 'Sem acesso a este profissional.'); END IF;
  RETURN jsonb_build_object('ok', true);
END $$;

CREATE FUNCTION public.equipe_aceitar(_codigo text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.equipe_acessos%ROWTYPE;
  invalido jsonb := jsonb_build_object('ok', false, 'erro', 'Convite inválido ou vencido. Peça um novo link.');
BEGIN
  IF auth.uid() IS NULL THEN RETURN invalido; END IF;
  SELECT * INTO a FROM public.equipe_acessos
  WHERE convite_hash = encode(extensions.digest(coalesce(_codigo, ''), 'sha256'), 'hex') FOR UPDATE;
  IF NOT FOUND OR a.convite_expira < now() THEN RETURN invalido; END IF;
  IF public.owns_barbearia(a.barbearia_id) THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'Você é o dono deste estabelecimento. Envie o link ao profissional.');
  END IF;
  BEGIN
    UPDATE public.equipe_acessos SET user_id = auth.uid(), aceito_em = now(), convite_hash = NULL, convite_expira = NULL
    WHERE barbeiro_id = a.barbeiro_id;
  EXCEPTION WHEN unique_violation THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'Esta conta já está ligada a outro profissional deste estabelecimento.');
  END;
  RETURN jsonb_build_object('ok', true);
END $$;

-- Acesso válido de quem está logado; vazio se removido ou se o profissional foi inativado.
CREATE FUNCTION public._equipe_acesso(_barbeiro_id uuid) RETURNS public.equipe_acessos
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT a.* FROM public.equipe_acessos a JOIN public.barbeiros b ON b.id = a.barbeiro_id AND b.ativo
  WHERE a.barbeiro_id = _barbeiro_id AND a.user_id = auth.uid() AND a.aceito_em IS NOT NULL;
$$;

CREATE FUNCTION public.equipe_meus_acessos() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object('barbeiro_id', b.id, 'profissional', b.nome, 'barbearia_id', s.id, 'barbearia', s.nome, 'fuso', s.fuso,
    'ver_agenda_equipe', a.ver_agenda_equipe, 'ver_contato_cliente', a.ver_contato_cliente, 'alterar_status', a.alterar_status, 'ver_ganhos', a.ver_ganhos)
    ORDER BY a.aceito_em), '[]')
  FROM public.equipe_acessos a
  JOIN public.barbeiros b ON b.id = a.barbeiro_id AND b.ativo
  JOIN public.barbearias s ON s.id = a.barbearia_id
  WHERE a.user_id = auth.uid() AND a.aceito_em IS NOT NULL;
$$;

-- Dia do profissional. De colega só aparece o horário ocupado, sem cliente, serviço ou valor.
CREATE FUNCTION public.equipe_agenda(_barbeiro_id uuid, _dia date) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.equipe_acessos; v_fuso text;
BEGIN
  a := public._equipe_acesso(_barbeiro_id);
  IF a.barbeiro_id IS NULL THEN RETURN NULL; END IF;
  SELECT fuso INTO v_fuso FROM public.barbearias WHERE id = a.barbearia_id;
  RETURN (SELECT coalesce(jsonb_agg(r ORDER BY r.inicio, r.profissional), '[]') FROM (
    SELECT CASE WHEN x.barbeiro_id = _barbeiro_id THEN x.id END AS id,
      x.barbeiro_id = _barbeiro_id AS meu, p.nome AS profissional, x.inicio, x.fim, x.status,
      CASE WHEN x.barbeiro_id = _barbeiro_id THEN x.cliente END AS cliente,
      CASE WHEN x.barbeiro_id = _barbeiro_id AND a.ver_contato_cliente THEN x.cliente_whatsapp END AS whatsapp,
      CASE WHEN x.barbeiro_id = _barbeiro_id THEN coalesce(nullif(x.resumo, ''), s.nome) END AS servico,
      CASE WHEN x.barbeiro_id = _barbeiro_id THEN x.total END AS total,
      CASE WHEN x.barbeiro_id = _barbeiro_id THEN x.forma_pagamento END AS forma_pagamento
    FROM public.agendamentos x
    JOIN public.barbeiros p ON p.id = x.barbeiro_id
    LEFT JOIN public.servicos s ON s.id = x.servico_id
    WHERE x.barbearia_id = a.barbearia_id AND x.inicio IS NOT NULL AND (x.inicio AT TIME ZONE v_fuso)::date = _dia
      AND (x.barbeiro_id = _barbeiro_id OR (a.ver_agenda_equipe AND x.status IN ('pendente', 'confirmado', 'concluido')))
  ) r);
END $$;

-- Só os próprios atendimentos. Depois de concluído ou cancelado, correções são com o dono
-- (evita mexer em comissão já paga); falta apenas informar o pagamento, se ficou em branco.
CREATE FUNCTION public.equipe_atualizar_status(_barbeiro_id uuid, _id uuid, _status text, _forma text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.equipe_acessos; x public.agendamentos%ROWTYPE; v_fuso text;
  negado jsonb := jsonb_build_object('ok', false, 'erro', 'Você não pode alterar este atendimento.');
BEGIN
  a := public._equipe_acesso(_barbeiro_id);
  IF a.barbeiro_id IS NULL OR NOT a.alterar_status THEN RETURN negado; END IF;
  IF _status IS NULL OR _status NOT IN ('confirmado', 'concluido', 'cancelado', 'falta')
    OR (_forma IS NOT NULL AND _forma NOT IN ('dinheiro', 'pix', 'debito', 'credito', 'outro')) THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'Dados inválidos.');
  END IF;
  SELECT * INTO x FROM public.agendamentos WHERE id = _id AND barbeiro_id = _barbeiro_id AND barbearia_id = a.barbearia_id FOR UPDATE;
  IF NOT FOUND THEN RETURN negado; END IF;
  SELECT fuso INTO v_fuso FROM public.barbearias WHERE id = a.barbearia_id;
  IF _status IN ('concluido', 'falta') AND (x.inicio AT TIME ZONE v_fuso)::date > (now() AT TIME ZONE v_fuso)::date THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'Esse atendimento ainda não aconteceu.');
  END IF;
  IF x.status IN ('pendente', 'confirmado') THEN
    UPDATE public.agendamentos SET status = _status,
      forma_pagamento = CASE WHEN _status = 'concluido' THEN coalesce(_forma, forma_pagamento) ELSE forma_pagamento END
    WHERE id = _id;
  ELSIF x.status = 'concluido' AND _status = 'concluido' AND x.forma_pagamento IS NULL AND _forma IS NOT NULL THEN
    UPDATE public.agendamentos SET forma_pagamento = _forma WHERE id = _id;
  ELSE
    RETURN negado;
  END IF;
  RETURN jsonb_build_object('ok', true);
END $$;

-- ---------- Comissão por serviço ----------
-- Ordem: profissional naquele serviço, depois o serviço, depois o percentual do profissional.
CREATE TABLE public.comissao_servicos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  servico_id uuid NOT NULL,
  barbeiro_id uuid,
  percentual numeric(5,2) NOT NULL CHECK (percentual >= 0 AND percentual <= 100),
  FOREIGN KEY (servico_id, barbearia_id) REFERENCES public.servicos (id, barbearia_id) ON DELETE CASCADE,
  FOREIGN KEY (barbeiro_id, barbearia_id) REFERENCES public.barbeiros (id, barbearia_id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX comissao_servicos_geral ON public.comissao_servicos (servico_id) WHERE barbeiro_id IS NULL;
CREATE UNIQUE INDEX comissao_servicos_prof ON public.comissao_servicos (servico_id, barbeiro_id) WHERE barbeiro_id IS NOT NULL;
CREATE INDEX comissao_servicos_loja ON public.comissao_servicos (barbearia_id);
REVOKE ALL ON public.comissao_servicos FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.comissao_servicos TO authenticated;
GRANT ALL ON public.comissao_servicos TO service_role;
ALTER TABLE public.comissao_servicos ENABLE ROW LEVEL SECURITY;
CREATE POLICY comissao_servicos_dono ON public.comissao_servicos FOR ALL TO authenticated
  USING ((select public.owns_barbearia(barbearia_id))) WITH CHECK ((select public.owns_barbearia(barbearia_id)));
CREATE TRIGGER comissao_servicos_exigir_assinatura BEFORE INSERT OR UPDATE OR DELETE ON public.comissao_servicos
  FOR EACH ROW EXECUTE FUNCTION public.exigir_assinatura_ativa();

CREATE FUNCTION public._comissao_servicos_plano() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.percentual > 0 AND NOT public.recurso_liberado(NEW.barbearia_id, 'comissao_automatica') THEN
    RAISE EXCEPTION 'Comissão automática está disponível no plano Pro.';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER comissao_servicos_plano BEFORE INSERT OR UPDATE ON public.comissao_servicos
  FOR EACH ROW EXECUTE FUNCTION public._comissao_servicos_plano();

CREATE FUNCTION public._percentual_comissao(_barbeiro_id uuid, _servico_id uuid) RETURNS numeric
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(
    (SELECT percentual FROM public.comissao_servicos WHERE servico_id = _servico_id AND barbeiro_id = _barbeiro_id),
    (SELECT percentual FROM public.comissao_servicos WHERE servico_id = _servico_id AND barbeiro_id IS NULL),
    (SELECT comissao_percentual FROM public.barbeiros WHERE id = _barbeiro_id), 0);
$$;

-- Com vários serviços, o percentual é a média ponderada pelo preço de cada item.
CREATE OR REPLACE FUNCTION public.agendamentos_comissao() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_pct numeric; v_base numeric;
BEGIN
  IF NEW.status = 'concluido' AND NEW.forma_pagamento IS NOT NULL AND NEW.barbeiro_id IS NOT NULL THEN
    IF NEW.comissao_percentual IS NULL OR (TG_OP='UPDATE' AND NEW.barbeiro_id IS DISTINCT FROM OLD.barbeiro_id AND OLD.comissao_paga_em IS NULL) THEN
      SELECT sum(i.preco * public._percentual_comissao(NEW.barbeiro_id, i.servico_id)) / nullif(sum(i.preco), 0) INTO v_pct
      FROM public.agendamento_itens i WHERE i.agendamento_id = NEW.id;
      v_pct := coalesce(v_pct, public._percentual_comissao(NEW.barbeiro_id, NEW.servico_id));
      v_base := greatest(coalesce(NEW.total,0) - coalesce(NEW.produto_preco,0), 0);
      NEW.comissao_base := round(v_base, 2);
      NEW.comissao_percentual := round(v_pct, 2);
      NEW.comissao_valor := round(v_base * v_pct / 100, 2);
    END IF;
  ELSIF TG_OP='UPDATE' AND OLD.comissao_paga_em IS NULL THEN
    NEW.comissao_base := NULL; NEW.comissao_percentual := NULL; NEW.comissao_valor := NULL;
  END IF;
  RETURN NEW;
END $$;

-- ---------- Metas mensais ----------
-- A meta de um mês continua valendo nos seguintes até ser trocada; zero quer dizer "sem meta".
CREATE TABLE public.metas (
  barbeiro_id uuid NOT NULL,
  mes date NOT NULL CHECK (extract(day FROM mes) = 1),
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  faturamento numeric(12,2) NOT NULL DEFAULT 0 CHECK (faturamento >= 0),
  atendimentos int NOT NULL DEFAULT 0 CHECK (atendimentos >= 0),
  PRIMARY KEY (barbeiro_id, mes),
  FOREIGN KEY (barbeiro_id, barbearia_id) REFERENCES public.barbeiros (id, barbearia_id) ON DELETE CASCADE
);
CREATE INDEX metas_loja_idx ON public.metas (barbearia_id);
REVOKE ALL ON public.metas FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.metas TO authenticated;
GRANT ALL ON public.metas TO service_role;
ALTER TABLE public.metas ENABLE ROW LEVEL SECURITY;
CREATE POLICY metas_dono ON public.metas FOR ALL TO authenticated
  USING ((select public.owns_barbearia(barbearia_id))) WITH CHECK ((select public.owns_barbearia(barbearia_id)));
CREATE TRIGGER metas_exigir_assinatura BEFORE INSERT OR UPDATE OR DELETE ON public.metas
  FOR EACH ROW EXECUTE FUNCTION public.exigir_assinatura_ativa();

-- Realizado: atendimentos concluídos no mês, sem contar produtos.
CREATE FUNCTION public._meta_do_mes(_barbeiro_id uuid, _mes date) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'barbeiro_id', b.id, 'nome', b.nome,
    'meta_faturamento', coalesce(m.faturamento, 0), 'meta_atendimentos', coalesce(m.atendimentos, 0),
    'faturamento', r.faturamento, 'atendimentos', r.atendimentos)
  FROM public.barbeiros b
  JOIN public.barbearias s ON s.id = b.barbearia_id
  LEFT JOIN LATERAL (SELECT faturamento, atendimentos FROM public.metas WHERE barbeiro_id = b.id AND mes <= date_trunc('month', _mes)::date ORDER BY mes DESC LIMIT 1) m ON true
  CROSS JOIN LATERAL (
    SELECT coalesce(sum(greatest(x.total - coalesce(x.produto_preco, 0), 0)), 0) AS faturamento, count(*) AS atendimentos
    FROM public.agendamentos x
    WHERE x.barbeiro_id = b.id AND x.status = 'concluido' AND x.inicio IS NOT NULL
      AND date_trunc('month', x.inicio AT TIME ZONE s.fuso) = date_trunc('month', _mes::timestamp)) r
  WHERE b.id = _barbeiro_id;
$$;

CREATE FUNCTION public.metas_da_equipe(_barbearia_id uuid, _mes date) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.owns_barbearia(_barbearia_id) THEN RETURN NULL; END IF;
  RETURN (SELECT coalesce(jsonb_agg(public._meta_do_mes(b.id, _mes) ORDER BY b.created_at), '[]')
    FROM public.barbeiros b WHERE b.barbearia_id = _barbearia_id AND b.ativo);
END $$;

CREATE FUNCTION public.equipe_meta(_barbeiro_id uuid, _mes date) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF (public._equipe_acesso(_barbeiro_id)).barbeiro_id IS NULL THEN RETURN NULL; END IF;
  RETURN public._meta_do_mes(_barbeiro_id, _mes);
END $$;

REVOKE ALL ON FUNCTION public._equipe_sincronizar(), public._equipe_acesso(uuid), public._comissao_servicos_plano(),
  public._percentual_comissao(uuid, uuid), public._meta_do_mes(uuid, date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.equipe_convidar(uuid), public.equipe_permissoes(uuid, boolean, boolean, boolean, boolean), public.equipe_remover(uuid),
  public.equipe_aceitar(text), public.equipe_meus_acessos(), public.equipe_agenda(uuid, date), public.equipe_atualizar_status(uuid, uuid, text, text),
  public.metas_da_equipe(uuid, date), public.equipe_meta(uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.equipe_convidar(uuid), public.equipe_permissoes(uuid, boolean, boolean, boolean, boolean), public.equipe_remover(uuid),
  public.equipe_aceitar(text), public.equipe_meus_acessos(), public.equipe_agenda(uuid, date), public.equipe_atualizar_status(uuid, uuid, text, text),
  public.metas_da_equipe(uuid, date), public.equipe_meta(uuid, date) TO authenticated;
