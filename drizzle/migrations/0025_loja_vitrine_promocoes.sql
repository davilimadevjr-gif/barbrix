ALTER TABLE public.produtos
  ADD COLUMN IF NOT EXISTS categoria text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS fotos text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS preco_promocional numeric,
  ADD COLUMN IF NOT EXISTS promocao_inicio timestamptz,
  ADD COLUMN IF NOT EXISTS promocao_fim timestamptz;

ALTER TABLE public.produtos
  ADD CONSTRAINT produtos_categoria_tam CHECK (length(categoria) <= 40),
  ADD CONSTRAINT produtos_fotos_max CHECK (cardinality(fotos) <= 5),
  ADD CONSTRAINT produtos_promocao_valida CHECK (
    preco_promocional IS NULL OR (preco_promocional >= 0 AND preco_promocional < preco AND promocao_fim IS NOT NULL AND (promocao_inicio IS NULL OR promocao_fim > promocao_inicio))
  ) NOT VALID;

CREATE OR REPLACE FUNCTION public.preco_efetivo_produto(p public.produtos)
RETURNS numeric LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT CASE WHEN p.preco_promocional IS NOT NULL AND p.preco_promocional < p.preco
    AND (p.promocao_inicio IS NULL OR p.promocao_inicio <= now()) AND p.promocao_fim > now()
    THEN p.preco_promocional ELSE p.preco END
$$;

CREATE OR REPLACE FUNCTION public.produtos_mais_vendidos(_barbearia uuid)
RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT pid FROM (
    SELECT i.produto_id pid, sum(i.quantidade) q FROM public.pedido_itens i JOIN public.pedidos pe ON pe.id = i.pedido_id
      WHERE i.barbearia_id = _barbearia AND pe.status <> 'cancelado' AND pe.created_at > now() - interval '90 days' AND i.produto_id IS NOT NULL GROUP BY 1
    UNION ALL
    SELECT a.produto_id, count(*) FROM public.agendamentos a
      WHERE a.barbearia_id = _barbearia AND a.status = 'concluido' AND a.produto_id IS NOT NULL AND a.created_at > now() - interval '90 days' GROUP BY 1
  ) v GROUP BY pid HAVING sum(q) > 0 ORDER BY sum(q) DESC, pid LIMIT 3
$$;
REVOKE ALL ON FUNCTION public.produtos_mais_vendidos(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.produtos_mais_vendidos(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.catalogo_publico(_slug text) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $function$
 SELECT jsonb_build_object(
 'barbearia',jsonb_build_object('id',b.id,'nome',b.nome,'slug',b.slug,'logo',b.logo,'banner',b.banner,'cor_destaque',b.cor_destaque,'endereco',b.endereco,'whatsapp',b.whatsapp,'plano',b.plano,'fuso',b.fuso,'passo_grade',b.passo_grade,'antecedencia_min',b.antecedencia_min,'antecedencia_max_dias',b.antecedencia_max_dias,'prazo_cancelamento_min',b.prazo_cancelamento_min,'redes_sociais',b.redes_sociais,'fidelidade_ativa',b.fidelidade_ativa,'google_place_id',b.google_place_id,'localizacao_endereco',b.localizacao_endereco,'disponivel',public.acesso_barbearia(b.id)<>'leitura','cartao_presente_publico',b.cartao_presente_publico,'cartao_presente_valores',b.cartao_presente_valores,'segmento',b.segmento),
 'barbeiros',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',x.id,'barbearia_id',x.barbearia_id,'nome',x.nome,'foto',x.foto,'especialidades',x.especialidades,'avaliacao',x.avaliacao,'horarios',x.horarios,'portfolio',x.portfolio) ORDER BY x.created_at) FROM public.barbeiros x WHERE x.barbearia_id=b.id AND x.ativo),'[]'),
 'servicos',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',x.id,'barbearia_id',x.barbearia_id,'nome',x.nome,'categoria',x.categoria,'duracao',x.duracao,'margem_min',x.margem_min,'preco',x.preco) ORDER BY x.created_at) FROM public.servicos x WHERE x.barbearia_id=b.id),'[]'),
 'barbeiro_servicos',COALESCE((SELECT jsonb_agg(jsonb_build_object('barbeiro_id',x.barbeiro_id,'servico_id',x.servico_id,'preco',x.preco)) FROM public.barbeiro_servicos x WHERE x.barbearia_id=b.id),'[]'),
 'produtos',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',x.id,'barbearia_id',x.barbearia_id,'nome',x.nome,'foto',x.foto,'descricao',x.descricao,'preco',public.preco_efetivo_produto(x),'preco_original',x.preco,
    'promocao_fim',CASE WHEN public.preco_efetivo_produto(x) < x.preco THEN x.promocao_fim END,
    'categoria',x.categoria,'fotos',x.fotos,'mais_vendido',x.id IN (SELECT public.produtos_mais_vendidos(b.id)),
    'estoque',x.estoque,'comissao_barbeiro',0,'servicos_relacionados',x.servicos_relacionados) ORDER BY x.created_at) FROM public.produtos x WHERE x.barbearia_id=b.id),'[]'),
 'horarios',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',x.id,'barbearia_id',x.barbearia_id,'dia_semana',x.dia_semana,'inicio',x.inicio,'fim',x.fim,'intervalo',x.intervalo,'ativo',x.ativo)) FROM public.horarios x WHERE x.barbearia_id=b.id),'[]'),
 'bloqueios',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',x.id,'barbearia_id',x.barbearia_id,'data',x.data,'hora',x.hora,'motivo','')) FROM public.bloqueios x WHERE x.barbearia_id=b.id AND x.data>=to_char((now() AT TIME ZONE b.fuso)::date,'YYYY-MM-DD')),'[]'),
 'planos',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',p.id,'tipo',p.tipo,'nome',p.nome,'descricao',p.descricao,'preco',p.preco,'duracao_dias',p.duracao_dias,
    'servicos',COALESCE((SELECT jsonb_agg(jsonb_build_object('servico_id',s.servico_id,'nome',sv.nome,'quantidade',s.quantidade)) FROM public.clube_plano_servicos s JOIN public.servicos sv ON sv.id=s.servico_id WHERE s.plano_id=p.id),'[]')) ORDER BY p.preco)
   FROM public.clube_planos p WHERE p.barbearia_id=b.id AND p.ativo),'[]'))
 FROM public.barbearias b WHERE b.slug=_slug;
$function$;

CREATE OR REPLACE FUNCTION public.pedido_publico(_slug text, _itens jsonb, _cliente text, _whatsapp text, _entrega text, _chave_ip text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE b public.barbearias; v_tel text; v_id uuid; v_num bigint; v_total numeric := 0; it record; p public.produtos; v_n int := 0; v_preco numeric;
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
    v_preco := public.preco_efetivo_produto(p);
    INSERT INTO public.pedido_itens (pedido_id, barbearia_id, produto_id, quantidade, preco, custo, barbeiro_id)
      VALUES (v_id, b.id, p.id, it.q, v_preco, p.preco_custo, p.barbeiro_responsavel_id);
    UPDATE public.produtos SET estoque = estoque - it.q WHERE id = p.id;
    v_total := v_total + v_preco * it.q; v_n := v_n + it.q;
  END LOOP;
  UPDATE public.pedidos SET total = v_total WHERE id = v_id;
  RETURN jsonb_build_object('ok', true, 'id', v_id, 'numero', v_num, 'total', v_total, 'itens', v_n, 'barbearia_id', b.id, 'whatsapp', b.whatsapp);
EXCEPTION WHEN raise_exception THEN
  RETURN jsonb_build_object('ok', false, 'erro', SQLERRM);
END $$;
REVOKE ALL ON FUNCTION public.pedido_publico(text, jsonb, text, text, text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pedido_publico(text, jsonb, text, text, text, text) TO service_role;