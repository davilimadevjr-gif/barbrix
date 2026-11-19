ALTER TABLE public.agendamentos ADD COLUMN IF NOT EXISTS forma_pagamento text
  CHECK (forma_pagamento IS NULL OR forma_pagamento IN ('dinheiro','pix','debito','credito','outro'));
ALTER TABLE public.barbeiros ADD COLUMN IF NOT EXISTS user_id uuid;
CREATE UNIQUE INDEX IF NOT EXISTS barbeiros_user_uniq ON public.barbeiros (barbearia_id, user_id) WHERE user_id IS NOT NULL;
ALTER TABLE public.produtos ADD COLUMN IF NOT EXISTS estoque_minimo integer NOT NULL DEFAULT 3;

CREATE OR REPLACE FUNCTION public.painel_forma_pagamento(_id uuid, _forma text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF _forma IS NOT NULL AND _forma NOT IN ('dinheiro','pix','debito','credito','outro') THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'Forma de pagamento inválida.'); END IF;
  UPDATE public.agendamentos a SET forma_pagamento = _forma WHERE a.id = _id AND public.owns_barbearia(a.barbearia_id);
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'erro', 'Sem acesso a este agendamento.'); END IF;
  RETURN jsonb_build_object('ok', true);
END $$;

CREATE TABLE IF NOT EXISTS public.pedidos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  cliente text NOT NULL DEFAULT '',
  cliente_whatsapp text NOT NULL DEFAULT '',
  barbeiro_id uuid REFERENCES public.barbeiros(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'pago' CHECK (status IN ('pendente','pago','entregue','cancelado')),
  forma_pagamento text CHECK (forma_pagamento IS NULL OR forma_pagamento IN ('dinheiro','pix','debito','credito','outro')),
  total numeric NOT NULL DEFAULT 0 CHECK (total >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.pedido_itens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pedido_id uuid NOT NULL REFERENCES public.pedidos(id) ON DELETE CASCADE,
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  produto_id uuid REFERENCES public.produtos(id) ON DELETE SET NULL,
  quantidade integer NOT NULL DEFAULT 1 CHECK (quantidade > 0),
  preco numeric NOT NULL DEFAULT 0 CHECK (preco >= 0)
);
CREATE TABLE IF NOT EXISTS public.despesas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  data date NOT NULL,
  descricao text NOT NULL DEFAULT '' CHECK (length(descricao) <= 120),
  categoria text NOT NULL DEFAULT 'Outros',
  valor numeric NOT NULL CHECK (valor >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.painel_prefs (
  user_id uuid NOT NULL,
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  chave text NOT NULL,
  valor jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, barbearia_id, chave)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.pedidos, public.pedido_itens, public.despesas, public.painel_prefs TO authenticated;
GRANT ALL ON public.pedidos, public.pedido_itens, public.despesas, public.painel_prefs TO service_role;
ALTER TABLE public.pedidos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pedido_itens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.despesas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.painel_prefs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Dono gerencia pedidos" ON public.pedidos FOR ALL TO authenticated USING (public.owns_barbearia(barbearia_id)) WITH CHECK (public.owns_barbearia(barbearia_id));
CREATE POLICY "Dono gerencia itens" ON public.pedido_itens FOR ALL TO authenticated USING (public.owns_barbearia(barbearia_id)) WITH CHECK (public.owns_barbearia(barbearia_id));
CREATE POLICY "Dono gerencia despesas" ON public.despesas FOR ALL TO authenticated USING (public.owns_barbearia(barbearia_id)) WITH CHECK (public.owns_barbearia(barbearia_id));
CREATE POLICY "Usuario gerencia suas prefs" ON public.painel_prefs FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DROP TRIGGER IF EXISTS pedido_itens_vinculo ON public.pedido_itens;
CREATE OR REPLACE FUNCTION public.pedido_itens_validar() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.pedidos p WHERE p.id = NEW.pedido_id AND p.barbearia_id = NEW.barbearia_id) THEN RAISE EXCEPTION 'Pedido de outra barbearia.'; END IF;
  IF NEW.produto_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.produtos x WHERE x.id = NEW.produto_id AND x.barbearia_id = NEW.barbearia_id) THEN RAISE EXCEPTION 'Produto de outra barbearia.'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER pedido_itens_vinculo BEFORE INSERT OR UPDATE ON public.pedido_itens FOR EACH ROW EXECUTE FUNCTION public.pedido_itens_validar();

-- Relatório financeiro. Dono vê tudo; barbeiro ligado à conta vê só os próprios números.
CREATE OR REPLACE FUNCTION public.fin_relatorio(_barbearia_id uuid, _inicio date, _fim date, _barbeiro_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_fuso text; v_barb uuid := _barbeiro_id; v_dono boolean; r jsonb;
BEGIN
  IF _fim < _inicio OR _fim - _inicio > 400 THEN RAISE EXCEPTION 'Período inválido.'; END IF;
  v_dono := public.owns_barbearia(_barbearia_id);
  IF NOT v_dono THEN
    SELECT id INTO v_barb FROM public.barbeiros WHERE barbearia_id = _barbearia_id AND user_id = auth.uid() AND user_id IS NOT NULL;
    IF v_barb IS NULL THEN RETURN NULL; END IF;
  END IF;
  IF NOT public.recurso_liberado(_barbearia_id, 'relatorios') THEN RETURN jsonb_build_object('bloqueado', true); END IF;
  SELECT fuso INTO v_fuso FROM public.barbearias WHERE id = _barbearia_id;

  WITH a AS (
    SELECT x.*, (x.inicio AT TIME ZONE v_fuso) loc, (x.inicio AT TIME ZONE v_fuso)::date dia,
      coalesce(p.preco, 0) preco_produto, greatest(x.total - coalesce(p.preco, 0), 0) valor_servico
    FROM public.agendamentos x LEFT JOIN public.produtos p ON p.id = x.produto_id
    WHERE x.barbearia_id = _barbearia_id AND x.inicio IS NOT NULL
      AND (x.inicio AT TIME ZONE v_fuso)::date BETWEEN _inicio AND _fim
      AND (v_barb IS NULL OR x.barbeiro_id = v_barb)
  ), c AS (SELECT * FROM a WHERE status = 'concluido'),
  ped AS (
    SELECT p.*, (p.created_at AT TIME ZONE v_fuso)::date dia FROM public.pedidos p
    WHERE p.barbearia_id = _barbearia_id AND (p.created_at AT TIME ZONE v_fuso)::date BETWEEN _inicio AND _fim
      AND (v_barb IS NULL OR p.barbeiro_id = v_barb)
  ), pedok AS (SELECT * FROM ped WHERE status IN ('pago','entregue')),
  dias AS (SELECT d::date dia FROM generate_series(_inicio, _fim, interval '1 day') d),
  cap AS (  -- minutos de expediente por barbeiro no período
    SELECT h.barbeiro_id, sum(extract(epoch FROM (h.fim - h.inicio)) / 60) minutos
    FROM dias JOIN public.barbeiro_horarios h ON h.barbearia_id = _barbearia_id AND h.dia_semana = extract(dow FROM dias.dia)
    JOIN public.barbeiros b ON b.id = h.barbeiro_id AND b.ativo
    WHERE (v_barb IS NULL OR h.barbeiro_id = v_barb) GROUP BY h.barbeiro_id
  ), ocup AS (
    SELECT barbeiro_id, sum(extract(epoch FROM (fim - inicio)) / 60) minutos FROM a
    WHERE status IN ('pendente','confirmado','concluido') AND fim IS NOT NULL GROUP BY barbeiro_id
  ), itens AS (
    SELECT i.produto_id, i.quantidade, i.preco * i.quantidade valor FROM public.pedido_itens i JOIN pedok ON pedok.id = i.pedido_id
    UNION ALL SELECT produto_id, 1, preco_produto FROM c WHERE produto_id IS NOT NULL
  )
  SELECT jsonb_build_object(
    'barbeiro_id', v_barb, 'dono', v_dono,
    'kpis', jsonb_build_object(
      'faturamento_servicos', (SELECT coalesce(sum(valor_servico), 0) FROM c),
      'faturamento_loja', (SELECT coalesce(sum(preco_produto), 0) FROM c) + (SELECT coalesce(sum(total), 0) FROM pedok),
      'atendimentos', (SELECT count(*) FROM c),
      'pedidos', (SELECT count(*) FROM pedok) + (SELECT count(*) FROM c WHERE produto_id IS NOT NULL),
      'cancelamentos', (SELECT count(*) FROM a WHERE status = 'cancelado'),
      'faltas', (SELECT count(*) FROM a WHERE status = 'falta'),
      'despesas', CASE WHEN v_dono THEN (SELECT coalesce(sum(valor), 0) FROM public.despesas WHERE barbearia_id = _barbearia_id AND data BETWEEN _inicio AND _fim) ELSE 0 END,
      'ocupacao', (SELECT round(100 * coalesce((SELECT sum(minutos) FROM ocup), 0) / nullif((SELECT sum(minutos) FROM cap), 0), 1))
    ),
    'serie', (SELECT jsonb_agg(jsonb_build_object('dia', dias.dia,
        'servicos', coalesce((SELECT sum(valor_servico) FROM c WHERE c.dia = dias.dia), 0),
        'loja', coalesce((SELECT sum(preco_produto) FROM c WHERE c.dia = dias.dia), 0) + coalesce((SELECT sum(total) FROM pedok WHERE pedok.dia = dias.dia), 0),
        'atendimentos', (SELECT count(*) FROM c WHERE c.dia = dias.dia)) ORDER BY dias.dia) FROM dias),
    'por_servico', coalesce((SELECT jsonb_agg(t ORDER BY t.faturamento DESC) FROM (
        SELECT coalesce(s.nome, 'Sem serviço') nome, count(*) quantidade, sum(c.valor_servico) faturamento
        FROM c LEFT JOIN public.servicos s ON s.id = c.servico_id GROUP BY 1) t), '[]'),
    'por_pagamento', coalesce((SELECT jsonb_agg(t ORDER BY t.valor DESC) FROM (
        SELECT coalesce(forma_pagamento, 'nao_informado') forma, sum(v) valor, count(*) quantidade FROM (
          SELECT forma_pagamento, total v FROM c UNION ALL SELECT forma_pagamento, total FROM pedok) z GROUP BY 1) t), '[]'),
    'mapa_calor', coalesce((SELECT jsonb_agg(t) FROM (
        SELECT extract(dow FROM loc)::int dia_semana, extract(hour FROM loc)::int hora, count(*) quantidade
        FROM a WHERE status IN ('pendente','confirmado','concluido') GROUP BY 1, 2) t), '[]'),
    'equipe', coalesce((SELECT jsonb_agg(t ORDER BY t.faturamento DESC, t.atendimentos DESC) FROM (
        SELECT b.id, b.nome, count(c.id) atendimentos, coalesce(sum(c.total), 0) faturamento,
          CASE WHEN count(c.id) > 0 THEN round(sum(c.total) / count(c.id), 2) ELSE 0 END ticket_medio,
          round(100 * coalesce((SELECT minutos FROM ocup WHERE ocup.barbeiro_id = b.id), 0) / nullif((SELECT minutos FROM cap WHERE cap.barbeiro_id = b.id), 0), 1) ocupacao
        FROM public.barbeiros b LEFT JOIN c ON c.barbeiro_id = b.id
        WHERE b.barbearia_id = _barbearia_id AND (b.ativo OR c.id IS NOT NULL) AND (v_barb IS NULL OR b.id = v_barb)
        GROUP BY b.id, b.nome) t), '[]'),
    'loja', jsonb_build_object(
      'pedidos_status', coalesce((SELECT jsonb_object_agg(status, n) FROM (SELECT status, count(*) n FROM ped GROUP BY 1) t), '{}'),
      'mais_vendidos', coalesce((SELECT jsonb_agg(t ORDER BY t.quantidade DESC) FROM (
          SELECT coalesce(p.nome, 'Produto removido') nome, sum(itens.quantidade) quantidade, sum(itens.valor) faturamento
          FROM itens LEFT JOIN public.produtos p ON p.id = itens.produto_id GROUP BY 1 LIMIT 10) t), '[]'),
      'estoque_baixo', CASE WHEN v_dono THEN coalesce((SELECT jsonb_agg(jsonb_build_object('nome', nome, 'estoque', estoque, 'minimo', estoque_minimo) ORDER BY estoque)
          FROM public.produtos WHERE barbearia_id = _barbearia_id AND estoque <= estoque_minimo), '[]') ELSE '[]' END
    )
  ) INTO r;
  RETURN r;
END $$;

REVOKE ALL ON FUNCTION public.fin_relatorio(uuid, date, date, uuid), public.painel_forma_pagamento(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fin_relatorio(uuid, date, date, uuid), public.painel_forma_pagamento(uuid, text) TO authenticated, service_role;