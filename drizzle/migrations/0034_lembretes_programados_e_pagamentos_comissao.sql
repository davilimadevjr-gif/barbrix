CREATE TABLE public.lembretes_programados (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  cliente_id uuid NOT NULL REFERENCES public.clientes(id) ON DELETE CASCADE,
  frequencia text NOT NULL CHECK (frequencia IN ('semanal','quinzenal','mensal')),
  dia_semana smallint CHECK (dia_semana BETWEEN 0 AND 6),
  dia_mes smallint CHECK (dia_mes BETWEEN 1 AND 31),
  hora time NOT NULL DEFAULT '10:00',
  texto text NOT NULL CHECK (length(btrim(texto)) BETWEEN 1 AND 500),
  ativo boolean NOT NULL DEFAULT true,
  proximo_envio timestamptz NOT NULL DEFAULT now(),
  ultimo_envio timestamptz,
  criado_por uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT lembretes_programados_dia_chk CHECK ((frequencia = 'mensal' AND dia_mes IS NOT NULL) OR (frequencia <> 'mensal' AND dia_semana IS NOT NULL))
);
CREATE INDEX lembretes_programados_barbearia_idx ON public.lembretes_programados (barbearia_id, created_at DESC);
CREATE INDEX lembretes_programados_vencidos_idx ON public.lembretes_programados (proximo_envio) WHERE ativo;
CREATE UNIQUE INDEX lembretes_programados_um_ativo_idx ON public.lembretes_programados (cliente_id) WHERE ativo;
CREATE INDEX lembretes_programados_cliente_idx ON public.lembretes_programados (cliente_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lembretes_programados TO authenticated;
GRANT ALL ON public.lembretes_programados TO service_role;
ALTER TABLE public.lembretes_programados ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Dono gerencia lembretes programados" ON public.lembretes_programados FOR ALL TO authenticated
  USING ((select public.owns_barbearia(barbearia_id))) WITH CHECK ((select public.owns_barbearia(barbearia_id)));

-- Próxima data (estritamente depois de _apos) no fuso da barbearia
CREATE OR REPLACE FUNCTION public._proximo_lembrete(_freq text, _dia_semana smallint, _dia_mes smallint, _hora time, _fuso text, _apos timestamptz)
RETURNS timestamptz LANGUAGE plpgsql STABLE SET search_path = public AS $$
DECLARE d date := (_apos AT TIME ZONE _fuso)::date; c date; t timestamptz; m date;
BEGIN
  IF _freq = 'mensal' THEN
    m := date_trunc('month', d)::date;
    LOOP
      c := m + (least(_dia_mes::int, extract(day FROM (m + interval '1 month' - interval '1 day'))::int) - 1);
      t := (c + _hora) AT TIME ZONE _fuso;
      EXIT WHEN t > _apos;
      m := (m + interval '1 month')::date;
    END LOOP;
    RETURN t;
  END IF;
  c := d + ((_dia_semana::int - extract(dow FROM d)::int + 7) % 7);
  t := (c + _hora) AT TIME ZONE _fuso;
  IF t <= _apos THEN t := ((c + 7) + _hora) AT TIME ZONE _fuso; END IF;
  RETURN t;
END $$;

CREATE OR REPLACE FUNCTION public.lembretes_programados_antes() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_fuso text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.clientes c WHERE c.id = NEW.cliente_id AND c.barbearia_id = NEW.barbearia_id) THEN
    RAISE EXCEPTION 'Cliente não pertence a este estabelecimento.';
  END IF;
  NEW.updated_at := now();
  IF TG_OP = 'INSERT' THEN NEW.criado_por := auth.uid(); END IF;
  IF TG_OP = 'INSERT' OR NEW.frequencia IS DISTINCT FROM OLD.frequencia OR NEW.dia_semana IS DISTINCT FROM OLD.dia_semana
     OR NEW.dia_mes IS DISTINCT FROM OLD.dia_mes OR NEW.hora IS DISTINCT FROM OLD.hora OR (NEW.ativo AND NOT OLD.ativo) THEN
    SELECT fuso INTO v_fuso FROM public.barbearias WHERE id = NEW.barbearia_id;
    NEW.proximo_envio := public._proximo_lembrete(NEW.frequencia, NEW.dia_semana, NEW.dia_mes, NEW.hora, coalesce(v_fuso, 'America/Fortaleza'), now());
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER lembretes_programados_antes BEFORE INSERT OR UPDATE ON public.lembretes_programados
  FOR EACH ROW EXECUTE FUNCTION public.lembretes_programados_antes();

-- Lembretes vencidos (service_role). Avança o próximo envio na mesma transação, para não enviar em dobro.
CREATE OR REPLACE FUNCTION public.lembretes_programados_candidatos(_limite integer DEFAULT 100)
RETURNS TABLE(id uuid, barbearia_id uuid, cliente_id uuid, nome text, telefone text, barbeiro text, texto text, barbearia text, vencimento timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
DECLARE r record; v_prox timestamptz;
BEGIN
  FOR r IN
    SELECT l.id lid, l.barbearia_id bid, l.cliente_id cid, l.frequencia, l.dia_semana, l.dia_mes, l.hora, l.texto ltexto, l.proximo_envio venc,
           b.fuso, b.nome bnome, c.nome cnome, c.whatsapp, c.optout, c.consentimento_em
    FROM public.lembretes_programados l
      JOIN public.barbearias b ON b.id = l.barbearia_id
      JOIN public.clientes c ON c.id = l.cliente_id
    WHERE l.ativo AND l.proximo_envio <= now()
    ORDER BY l.proximo_envio LIMIT _limite FOR UPDATE OF l SKIP LOCKED
  LOOP
    IF r.frequencia = 'quinzenal' THEN
      v_prox := r.venc;
      LOOP
        v_prox := ((v_prox AT TIME ZONE r.fuso) + interval '14 days') AT TIME ZONE r.fuso;
        EXIT WHEN v_prox > now();
      END LOOP;
    ELSE
      v_prox := public._proximo_lembrete(r.frequencia, r.dia_semana, r.dia_mes, r.hora, r.fuso, now());
    END IF;
    UPDATE public.lembretes_programados lp SET proximo_envio = v_prox WHERE lp.id = r.lid;
    CONTINUE WHEN r.venc < now() - interval '12 hours'
      OR r.optout OR r.consentimento_em IS NULL OR NOT public.telefone_valido(r.whatsapp)
      OR public.acesso_barbearia(r.bid) = 'leitura';
    id := r.lid; barbearia_id := r.bid; cliente_id := r.cid; nome := r.cnome; telefone := r.whatsapp;
    barbeiro := (SELECT x.nome FROM public.agendamentos a JOIN public.barbeiros x ON x.id = a.barbeiro_id
                 WHERE a.barbearia_id = r.bid AND a.cliente_whatsapp = r.whatsapp AND a.status = 'concluido' ORDER BY a.inicio DESC LIMIT 1);
    texto := r.ltexto; barbearia := r.bnome; vencimento := r.venc;
    RETURN NEXT;
  END LOOP;
END $$;

REVOKE ALL ON FUNCTION public._proximo_lembrete(text, smallint, smallint, time, text, timestamptz), public.lembretes_programados_antes(), public.lembretes_programados_candidatos(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._proximo_lembrete(text, smallint, smallint, time, text, timestamptz), public.lembretes_programados_candidatos(integer) TO service_role;

-- Histórico de pagamentos de comissão
CREATE TABLE public.comissao_pagamentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  barbeiro_id uuid REFERENCES public.barbeiros(id) ON DELETE SET NULL,
  inicio date NOT NULL,
  fim date NOT NULL,
  valor numeric(10,2) NOT NULL,
  quantidade integer NOT NULL,
  pago_por uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX comissao_pagamentos_barbearia_idx ON public.comissao_pagamentos (barbearia_id, created_at DESC);
CREATE INDEX comissao_pagamentos_barbeiro_idx ON public.comissao_pagamentos (barbeiro_id);
GRANT SELECT ON public.comissao_pagamentos TO authenticated;
GRANT ALL ON public.comissao_pagamentos TO service_role;
ALTER TABLE public.comissao_pagamentos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Dono e o proprio profissional leem pagamentos" ON public.comissao_pagamentos FOR SELECT TO authenticated
  USING ((select public.owns_barbearia(barbearia_id)) OR barbeiro_id IN (SELECT b.id FROM public.barbeiros b WHERE b.user_id = (select auth.uid())));

CREATE OR REPLACE FUNCTION public.pagar_comissoes(_barbearia_id uuid, _barbeiro_id uuid, _inicio date, _fim date) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_fuso text; n int; v numeric;
BEGIN
  IF NOT public.owns_barbearia(_barbearia_id) THEN RETURN jsonb_build_object('ok',false,'erro','Só o dono pode registrar pagamentos.'); END IF;
  SELECT fuso INTO v_fuso FROM public.barbearias WHERE id=_barbearia_id;
  WITH u AS (UPDATE public.agendamentos SET comissao_paga_em = now()
    WHERE barbearia_id=_barbearia_id AND barbeiro_id=_barbeiro_id AND comissao_valor IS NOT NULL AND comissao_paga_em IS NULL
      AND (inicio AT TIME ZONE v_fuso)::date BETWEEN _inicio AND _fim RETURNING comissao_valor)
  SELECT count(*), coalesce(sum(comissao_valor),0) INTO n, v FROM u;
  IF n > 0 THEN
    INSERT INTO public.comissao_pagamentos (barbearia_id, barbeiro_id, inicio, fim, valor, quantidade, pago_por)
    VALUES (_barbearia_id, _barbeiro_id, _inicio, _fim, v, n, auth.uid());
  END IF;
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
    'serie', coalesce((SELECT jsonb_agg(t ORDER BY t.dia) FROM (
      SELECT (c.inicio AT TIME ZONE v_fuso)::date dia, sum(c.comissao_base) gerado, sum(c.comissao_valor) comissao, count(*) atendimentos
      FROM c GROUP BY 1) t),'[]'),
    'pagamentos', coalesce((SELECT jsonb_agg(t ORDER BY t.created_at DESC) FROM (
      SELECT p.id, p.created_at, coalesce(b.nome,'Profissional removido') barbeiro, p.inicio, p.fim, p.valor, p.quantidade
      FROM public.comissao_pagamentos p LEFT JOIN public.barbeiros b ON b.id=p.barbeiro_id
      WHERE p.barbearia_id=_barbearia_id AND (v_barb IS NULL OR p.barbeiro_id=v_barb)
      ORDER BY p.created_at DESC LIMIT 200) t),'[]'),
    'historico', coalesce((SELECT jsonb_agg(t ORDER BY t.inicio DESC) FROM (
      SELECT c.id, c.inicio, b.nome barbeiro, coalesce(s.nome,'Serviço') servico, c.comissao_base valor, c.comissao_percentual percentual,
        c.comissao_valor comissao, c.comissao_base - c.comissao_valor barbearia, c.comissao_paga_em paga_em
      FROM c LEFT JOIN public.barbeiros b ON b.id=c.barbeiro_id LEFT JOIN public.servicos s ON s.id=c.servico_id
      ORDER BY c.inicio DESC LIMIT 500) t),'[]')
  ) INTO r;
  RETURN r;
END $$;