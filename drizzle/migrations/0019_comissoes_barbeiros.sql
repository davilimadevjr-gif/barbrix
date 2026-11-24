ALTER TABLE public.barbeiros ADD COLUMN IF NOT EXISTS comissao_percentual numeric(5,2) NOT NULL DEFAULT 0 CHECK (comissao_percentual >= 0 AND comissao_percentual <= 100);
ALTER TABLE public.agendamentos ADD COLUMN IF NOT EXISTS comissao_base numeric(10,2);
ALTER TABLE public.agendamentos ADD COLUMN IF NOT EXISTS comissao_percentual numeric(5,2);
ALTER TABLE public.agendamentos ADD COLUMN IF NOT EXISTS comissao_valor numeric(10,2);
ALTER TABLE public.agendamentos ADD COLUMN IF NOT EXISTS comissao_paga_em timestamptz;
CREATE INDEX IF NOT EXISTS agendamentos_comissao_idx ON public.agendamentos (barbearia_id, barbeiro_id, inicio) WHERE comissao_valor IS NOT NULL;

-- Percentual só muda no plano com comissão liberada
CREATE OR REPLACE FUNCTION public.barbeiros_limitar_comissao() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NEW.comissao_percentual > 0 AND (TG_OP='INSERT' OR NEW.comissao_percentual IS DISTINCT FROM OLD.comissao_percentual)
     AND NOT public.recurso_liberado(NEW.barbearia_id, 'comissao_automatica') THEN
    RAISE EXCEPTION 'Comissão automática está disponível no plano Pro.';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS barbeiros_limite_comissao ON public.barbeiros;
CREATE TRIGGER barbeiros_limite_comissao BEFORE INSERT OR UPDATE OF comissao_percentual ON public.barbeiros FOR EACH ROW EXECUTE FUNCTION public.barbeiros_limitar_comissao();

-- Fotografa a comissão quando o atendimento fica concluído e pago
CREATE OR REPLACE FUNCTION public.agendamentos_comissao() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_pct numeric; v_base numeric;
BEGIN
  IF NEW.status = 'concluido' AND NEW.forma_pagamento IS NOT NULL AND NEW.barbeiro_id IS NOT NULL THEN
    IF NEW.comissao_percentual IS NULL OR (TG_OP='UPDATE' AND NEW.barbeiro_id IS DISTINCT FROM OLD.barbeiro_id AND OLD.comissao_paga_em IS NULL) THEN
      SELECT comissao_percentual INTO v_pct FROM public.barbeiros WHERE id = NEW.barbeiro_id;
      v_base := greatest(coalesce(NEW.total,0) - coalesce(NEW.produto_preco,0), 0);
      NEW.comissao_base := round(v_base, 2);
      NEW.comissao_percentual := coalesce(v_pct, 0);
      NEW.comissao_valor := round(v_base * coalesce(v_pct,0) / 100, 2);
    END IF;
  ELSIF TG_OP='UPDATE' AND OLD.comissao_paga_em IS NULL THEN
    NEW.comissao_base := NULL; NEW.comissao_percentual := NULL; NEW.comissao_valor := NULL;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS agendamentos_comissao ON public.agendamentos;
CREATE TRIGGER agendamentos_comissao BEFORE INSERT OR UPDATE OF status, forma_pagamento, barbeiro_id ON public.agendamentos FOR EACH ROW EXECUTE FUNCTION public.agendamentos_comissao();

CREATE OR REPLACE FUNCTION public.definir_comissao_barbeiro(_barbeiro_id uuid, _percentual numeric) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF _percentual IS NULL OR _percentual < 0 OR _percentual > 100 THEN RETURN jsonb_build_object('ok',false,'erro','Informe um percentual entre 0 e 100.'); END IF;
  UPDATE public.barbeiros b SET comissao_percentual = round(_percentual,2) WHERE b.id = _barbeiro_id AND public.owns_barbearia(b.barbearia_id);
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'erro','Só o dono da barbearia pode alterar comissões.'); END IF;
  RETURN jsonb_build_object('ok',true);
END $$;

CREATE OR REPLACE FUNCTION public.pagar_comissoes(_barbearia_id uuid, _barbeiro_id uuid, _inicio date, _fim date) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_fuso text; n int; v numeric;
BEGIN
  IF NOT public.owns_barbearia(_barbearia_id) THEN RETURN jsonb_build_object('ok',false,'erro','Só o dono pode registrar pagamentos.'); END IF;
  SELECT fuso INTO v_fuso FROM public.barbearias WHERE id=_barbearia_id;
  WITH u AS (UPDATE public.agendamentos SET comissao_paga_em = now()
    WHERE barbearia_id=_barbearia_id AND barbeiro_id=_barbeiro_id AND comissao_valor IS NOT NULL AND comissao_paga_em IS NULL
      AND (inicio AT TIME ZONE v_fuso)::date BETWEEN _inicio AND _fim RETURNING comissao_valor)
  SELECT count(*), coalesce(sum(comissao_valor),0) INTO n, v FROM u;
  RETURN jsonb_build_object('ok',true,'quantidade',n,'valor',v);
END $$;

CREATE OR REPLACE FUNCTION public.comissoes_relatorio(_barbearia_id uuid, _inicio date, _fim date, _barbeiro_id uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE v_fuso text; v_barb uuid := _barbeiro_id; v_dono boolean; r jsonb;
BEGIN
  IF _fim < _inicio OR _fim - _inicio > 400 THEN RAISE EXCEPTION 'Período inválido.'; END IF;
  v_dono := public.owns_barbearia(_barbearia_id);
  IF NOT v_dono THEN
    SELECT id INTO v_barb FROM public.barbeiros WHERE barbearia_id=_barbearia_id AND user_id=auth.uid() AND user_id IS NOT NULL;
    IF v_barb IS NULL THEN RETURN NULL; END IF;
  END IF;
  IF NOT public.recurso_liberado(_barbearia_id,'comissao_automatica') THEN RETURN jsonb_build_object('bloqueado',true,'dono',v_dono); END IF;
  SELECT fuso INTO v_fuso FROM public.barbearias WHERE id=_barbearia_id;
  WITH c AS (
    SELECT a.id, a.barbeiro_id, a.servico_id, a.cliente, a.inicio, a.comissao_base, a.comissao_percentual, a.comissao_valor, a.comissao_paga_em
    FROM public.agendamentos a
    WHERE a.barbearia_id=_barbearia_id AND a.comissao_valor IS NOT NULL
      AND (a.inicio AT TIME ZONE v_fuso)::date BETWEEN _inicio AND _fim
      AND (v_barb IS NULL OR a.barbeiro_id=v_barb)
  )
  SELECT jsonb_build_object('dono',v_dono,'barbeiro_id',v_barb,
    'resumo', jsonb_build_object(
      'gerado',(SELECT coalesce(sum(comissao_base),0) FROM c),
      'comissoes',(SELECT coalesce(sum(comissao_valor),0) FROM c),
      'pagas',(SELECT coalesce(sum(comissao_valor),0) FROM c WHERE comissao_paga_em IS NOT NULL),
      'a_pagar',(SELECT coalesce(sum(comissao_valor),0) FROM c WHERE comissao_paga_em IS NULL),
      'barbearia',(SELECT coalesce(sum(comissao_base - comissao_valor),0) FROM c),
      'atendimentos',(SELECT count(*) FROM c)),
    'por_barbeiro', coalesce((SELECT jsonb_agg(t ORDER BY t.gerado DESC) FROM (
      SELECT b.id, b.nome, b.comissao_percentual percentual_atual, count(c.id) atendimentos,
        coalesce(sum(c.comissao_base),0) gerado, coalesce(sum(c.comissao_valor),0) comissao,
        coalesce(sum(c.comissao_valor) FILTER (WHERE c.comissao_paga_em IS NOT NULL),0) pagas,
        coalesce(sum(c.comissao_valor) FILTER (WHERE c.comissao_paga_em IS NULL),0) a_pagar,
        coalesce(sum(c.comissao_base - c.comissao_valor),0) barbearia
      FROM public.barbeiros b LEFT JOIN c ON c.barbeiro_id=b.id
      WHERE b.barbearia_id=_barbearia_id AND (b.ativo OR c.id IS NOT NULL) AND (v_barb IS NULL OR b.id=v_barb)
      GROUP BY b.id) t),'[]'),
    'historico', coalesce((SELECT jsonb_agg(t ORDER BY t.inicio DESC) FROM (
      SELECT c.id, c.inicio, b.nome barbeiro, coalesce(s.nome,'Serviço') servico, c.comissao_base valor, c.comissao_percentual percentual,
        c.comissao_valor comissao, c.comissao_base - c.comissao_valor barbearia, c.comissao_paga_em paga_em
      FROM c LEFT JOIN public.barbeiros b ON b.id=c.barbeiro_id LEFT JOIN public.servicos s ON s.id=c.servico_id
      ORDER BY c.inicio DESC LIMIT 500) t),'[]')
  ) INTO r;
  RETURN r;
END $$;

REVOKE ALL ON FUNCTION public.definir_comissao_barbeiro(uuid,numeric), public.pagar_comissoes(uuid,uuid,date,date), public.comissoes_relatorio(uuid,date,date,uuid), public.agendamentos_comissao(), public.barbeiros_limitar_comissao() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.definir_comissao_barbeiro(uuid,numeric), public.pagar_comissoes(uuid,uuid,date,date), public.comissoes_relatorio(uuid,date,date,uuid) TO authenticated, service_role;