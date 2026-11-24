CREATE OR REPLACE FUNCTION public.pedido_publico(_slug text, _itens jsonb, _cliente text, _whatsapp text, _entrega text, _chave_ip text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE b public.barbearias; v_tel text; v_id uuid; v_num bigint; v_total numeric := 0; it record; p public.produtos; v_n int := 0;
BEGIN
  SELECT * INTO b FROM public.barbearias WHERE slug = _slug;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'erro', 'Estabelecimento não encontrado.'); END IF;
  IF public.acesso_barbearia(b.id) = 'leitura' THEN RETURN jsonb_build_object('ok', false, 'erro', 'A loja está indisponível no momento.'); END IF;
  IF length(trim(coalesce(_cliente,''))) < 2 THEN RETURN jsonb_build_object('ok', false, 'erro', 'Informe seu nome.'); END IF;
  IF NOT public.telefone_valido(_whatsapp) THEN RETURN jsonb_build_object('ok', false, 'erro', 'Informe um WhatsApp válido.'); END IF;
  IF _entrega NOT IN ('retirar','agendamento') THEN RETURN jsonb_build_object('ok', false, 'erro', 'Forma de entrega inválida.'); END IF;
  IF jsonb_typeof(_itens) <> 'array' OR jsonb_array_length(_itens) = 0 OR jsonb_array_length(_itens) > 30 THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'Carrinho vazio ou grande demais.'); END IF;
  v_tel := public.telefone_canonico(_whatsapp);
  IF (SELECT count(*) FROM public.tentativas_agendamento WHERE barbearia_id = b.id AND chave = 'loja:' || _chave_ip AND created_at > now() - interval '1 hour') >= b.limite_tentativas_hora
     OR (SELECT count(*) FROM public.pedidos WHERE barbearia_id = b.id AND origem = 'loja' AND cliente_whatsapp = v_tel AND status = 'pendente') >= 3 THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'Você já tem pedidos em aberto. Aguarde o estabelecimento ou fale pelo WhatsApp.');
  END IF;
  INSERT INTO public.tentativas_agendamento (barbearia_id, chave) VALUES (b.id, 'loja:' || _chave_ip);
  INSERT INTO public.pedidos (barbearia_id, cliente, cliente_whatsapp, status, total, origem, etapa, entrega, lido)
    VALUES (b.id, left(trim(_cliente), 120), v_tel, 'pendente', 0, 'loja', 'novo', _entrega, false) RETURNING id, numero INTO v_id, v_num;
  FOR it IN SELECT (e->>'produto_id')::uuid pid, sum((e->>'quantidade')::int) q FROM jsonb_array_elements(_itens) e GROUP BY 1 LOOP
    IF it.q IS NULL OR it.q < 1 OR it.q > 50 THEN RAISE EXCEPTION 'Quantidade inválida.'; END IF;
    SELECT * INTO p FROM public.produtos WHERE id = it.pid AND barbearia_id = b.id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Produto indisponível.'; END IF;
    IF p.estoque < it.q THEN RAISE EXCEPTION 'Estoque insuficiente de %: restam %.', p.nome, p.estoque; END IF;
    INSERT INTO public.pedido_itens (pedido_id, barbearia_id, produto_id, quantidade, preco, custo, barbeiro_id)
      VALUES (v_id, b.id, p.id, it.q, p.preco, p.preco_custo, p.barbeiro_responsavel_id);
    UPDATE public.produtos SET estoque = estoque - it.q WHERE id = p.id;
    v_total := v_total + p.preco * it.q; v_n := v_n + it.q;
  END LOOP;
  UPDATE public.pedidos SET total = v_total WHERE id = v_id;
  RETURN jsonb_build_object('ok', true, 'id', v_id, 'numero', v_num, 'total', v_total, 'itens', v_n, 'barbearia_id', b.id, 'whatsapp', b.whatsapp);
EXCEPTION WHEN raise_exception THEN
  RETURN jsonb_build_object('ok', false, 'erro', SQLERRM);
END $$;
REVOKE ALL ON FUNCTION public.pedido_publico(text, jsonb, text, text, text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pedido_publico(text, jsonb, text, text, text, text) TO service_role;