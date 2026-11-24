ALTER TABLE public.produtos ADD COLUMN IF NOT EXISTS preco_custo numeric NOT NULL DEFAULT 0;
ALTER TABLE public.produtos ADD COLUMN IF NOT EXISTS barbeiro_responsavel_id uuid REFERENCES public.barbeiros(id) ON DELETE SET NULL;
ALTER TABLE public.produtos ADD CONSTRAINT produtos_estoque_nao_negativo CHECK (estoque >= 0) NOT VALID;
ALTER TABLE public.produtos ADD CONSTRAINT produtos_custo_nao_negativo CHECK (preco_custo >= 0) NOT VALID;

ALTER TABLE public.pedido_itens ADD COLUMN IF NOT EXISTS custo numeric;
ALTER TABLE public.pedido_itens ADD COLUMN IF NOT EXISTS barbeiro_id uuid REFERENCES public.barbeiros(id) ON DELETE SET NULL;
ALTER TABLE public.agendamentos ADD COLUMN IF NOT EXISTS produto_preco numeric;
ALTER TABLE public.agendamentos ADD COLUMN IF NOT EXISTS produto_custo numeric;

CREATE OR REPLACE FUNCTION public.produtos_validar_responsavel() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.barbeiro_responsavel_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.barbeiros b WHERE b.id = NEW.barbeiro_responsavel_id AND b.barbearia_id = NEW.barbearia_id) THEN
    RAISE EXCEPTION 'Barbeiro de outra barbearia.'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER produtos_responsavel_vinculo BEFORE INSERT OR UPDATE ON public.produtos FOR EACH ROW EXECUTE FUNCTION public.produtos_validar_responsavel();

-- Registro de venda avulsa: trava o produto, confere estoque, grava preço/custo/vendedor e baixa estoque.
CREATE OR REPLACE FUNCTION public.registrar_venda_produto(_barbearia_id uuid, _produto_id uuid, _quantidade integer, _barbeiro_id uuid, _cliente text, _status text, _forma text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p public.produtos; v_id uuid;
BEGIN
  IF NOT public.owns_barbearia(_barbearia_id) THEN RAISE EXCEPTION 'Sem permissão.'; END IF;
  IF _quantidade IS NULL OR _quantidade < 1 OR _quantidade > 1000 THEN RAISE EXCEPTION 'Quantidade inválida.'; END IF;
  IF _status NOT IN ('pendente','pago','entregue') THEN RAISE EXCEPTION 'Status inválido.'; END IF;
  SELECT * INTO p FROM public.produtos WHERE id = _produto_id AND barbearia_id = _barbearia_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Produto não encontrado.'; END IF;
  IF p.estoque < _quantidade THEN RAISE EXCEPTION 'Estoque insuficiente: restam % unidade(s).', p.estoque; END IF;
  IF _barbeiro_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.barbeiros WHERE id = _barbeiro_id AND barbearia_id = _barbearia_id) THEN RAISE EXCEPTION 'Barbeiro inválido.'; END IF;
  INSERT INTO public.pedidos (barbearia_id, cliente, cliente_whatsapp, barbeiro_id, status, forma_pagamento, total)
    VALUES (_barbearia_id, left(coalesce(_cliente,''), 120), '', _barbeiro_id, _status, nullif(_forma,''), p.preco * _quantidade) RETURNING id INTO v_id;
  INSERT INTO public.pedido_itens (pedido_id, barbearia_id, produto_id, quantidade, preco, custo, barbeiro_id)
    VALUES (v_id, _barbearia_id, p.id, _quantidade, p.preco, p.preco_custo, _barbeiro_id);
  UPDATE public.produtos SET estoque = estoque - _quantidade WHERE id = p.id;
  RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.registrar_venda_produto(uuid, uuid, integer, uuid, text, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.registrar_venda_produto(uuid, uuid, integer, uuid, text, text, text) TO authenticated, service_role;

-- Cancelar pedido devolve o estoque; reabrir baixa de novo (sem deixar negativo).
CREATE OR REPLACE FUNCTION public.pedidos_estoque_status() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE i record;
BEGIN
  IF NEW.status = OLD.status THEN RETURN NEW; END IF;
  IF NEW.status = 'cancelado' THEN
    UPDATE public.produtos x SET estoque = x.estoque + t.q FROM (SELECT produto_id, sum(quantidade) q FROM public.pedido_itens WHERE pedido_id = NEW.id AND produto_id IS NOT NULL GROUP BY 1) t WHERE x.id = t.produto_id;
  ELSIF OLD.status = 'cancelado' THEN
    FOR i IN SELECT produto_id, sum(quantidade) q FROM public.pedido_itens WHERE pedido_id = NEW.id AND produto_id IS NOT NULL GROUP BY 1 LOOP
      UPDATE public.produtos SET estoque = estoque - i.q WHERE id = i.produto_id AND estoque >= i.q;
      IF NOT FOUND THEN RAISE EXCEPTION 'Estoque insuficiente para reabrir o pedido.'; END IF;
    END LOOP;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER pedidos_estoque AFTER UPDATE OF status ON public.pedidos FOR EACH ROW EXECUTE FUNCTION public.pedidos_estoque_status();

-- Itens inseridos por outros caminhos: grava custo do momento.
CREATE OR REPLACE FUNCTION public.pedido_itens_custo() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.custo IS NULL AND NEW.produto_id IS NOT NULL THEN SELECT preco_custo INTO NEW.custo FROM public.produtos WHERE id = NEW.produto_id; END IF;
  IF NEW.barbeiro_id IS NULL THEN SELECT barbeiro_id INTO NEW.barbeiro_id FROM public.pedidos WHERE id = NEW.pedido_id; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER pedido_itens_custo BEFORE INSERT ON public.pedido_itens FOR EACH ROW EXECUTE FUNCTION public.pedido_itens_custo();

-- Produto no agendamento: ao concluir, grava preço/custo e baixa 1 do estoque; ao desfazer, devolve.
CREATE OR REPLACE FUNCTION public.agendamentos_produto_estoque() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.produto_id IS NULL THEN RETURN NEW; END IF;
  IF NEW.status = 'concluido' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'concluido') THEN
    SELECT preco, preco_custo INTO NEW.produto_preco, NEW.produto_custo FROM public.produtos WHERE id = NEW.produto_id;
    UPDATE public.produtos SET estoque = greatest(estoque - 1, 0) WHERE id = NEW.produto_id;
  ELSIF TG_OP = 'UPDATE' AND OLD.status = 'concluido' AND NEW.status <> 'concluido' AND OLD.produto_custo IS NOT NULL THEN
    UPDATE public.produtos SET estoque = estoque + 1 WHERE id = NEW.produto_id;
    NEW.produto_preco := NULL; NEW.produto_custo := NULL;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER agendamentos_produto_estoque BEFORE INSERT OR UPDATE OF status ON public.agendamentos FOR EACH ROW EXECUTE FUNCTION public.agendamentos_produto_estoque();

-- Relatório de produtos (lucro realizado com preço/custo da venda).
CREATE OR REPLACE FUNCTION public.produtos_relatorio(_barbearia_id uuid, _inicio date, _fim date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_fuso text; r jsonb;
BEGIN
  IF _fim < _inicio OR _fim - _inicio > 400 THEN RAISE EXCEPTION 'Período inválido.'; END IF;
  IF NOT public.owns_barbearia(_barbearia_id) THEN RETURN NULL; END IF;
  IF NOT public.recurso_liberado(_barbearia_id, 'relatorios') THEN RETURN jsonb_build_object('bloqueado', true); END IF;
  SELECT fuso INTO v_fuso FROM public.barbearias WHERE id = _barbearia_id;
  WITH v AS (
    SELECT i.produto_id, coalesce(i.barbeiro_id, pd.barbeiro_id) barbeiro_id, pd.id venda, i.quantidade q,
      i.preco * i.quantidade fat, coalesce(i.custo, pr.preco_custo, 0) * i.quantidade custo
    FROM public.pedido_itens i JOIN public.pedidos pd ON pd.id = i.pedido_id LEFT JOIN public.produtos pr ON pr.id = i.produto_id
    WHERE pd.barbearia_id = _barbearia_id AND pd.status IN ('pago','entregue')
      AND (pd.created_at AT TIME ZONE v_fuso)::date BETWEEN _inicio AND _fim
    UNION ALL
    SELECT a.produto_id, a.barbeiro_id, a.id, 1, coalesce(a.produto_preco, pr.preco, 0), coalesce(a.produto_custo, pr.preco_custo, 0)
    FROM public.agendamentos a LEFT JOIN public.produtos pr ON pr.id = a.produto_id
    WHERE a.barbearia_id = _barbearia_id AND a.status = 'concluido' AND a.produto_id IS NOT NULL AND a.inicio IS NOT NULL
      AND (a.inicio AT TIME ZONE v_fuso)::date BETWEEN _inicio AND _fim
  )
  SELECT jsonb_build_object(
    'quantidade', coalesce((SELECT sum(q) FROM v), 0),
    'vendas', (SELECT count(DISTINCT venda) FROM v),
    'faturamento', coalesce((SELECT sum(fat) FROM v), 0),
    'custo', coalesce((SELECT sum(custo) FROM v), 0),
    'lucro', coalesce((SELECT sum(fat - custo) FROM v), 0),
    'por_produto', coalesce((SELECT jsonb_agg(t ORDER BY t.quantidade DESC) FROM (
      SELECT v.produto_id id, coalesce(p.nome, 'Produto removido') nome, sum(q) quantidade, sum(fat) faturamento, sum(fat - custo) lucro,
        CASE WHEN sum(fat) > 0 THEN round(sum(fat - custo) / sum(fat) * 100, 1) ELSE 0 END margem
      FROM v LEFT JOIN public.produtos p ON p.id = v.produto_id GROUP BY 1, 2) t), '[]'),
    'por_barbeiro', coalesce((SELECT jsonb_agg(t ORDER BY t.lucro DESC) FROM (
      SELECT v.barbeiro_id id, coalesce(b.nome, 'Sem barbeiro') nome, count(DISTINCT venda) vendas, sum(q) quantidade, sum(fat) faturamento, sum(fat - custo) lucro
      FROM v LEFT JOIN public.barbeiros b ON b.id = v.barbeiro_id GROUP BY 1, 2) t), '[]')
  ) INTO r;
  RETURN r;
END $$;
REVOKE ALL ON FUNCTION public.produtos_relatorio(uuid, date, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.produtos_relatorio(uuid, date, date) TO authenticated, service_role;