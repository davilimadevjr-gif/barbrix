-- Fase 3: apresentação do estabelecimento e conta do cliente por código no WhatsApp.

ALTER TABLE public.barbearias
  ADD COLUMN descricao text NOT NULL DEFAULT '' CHECK (char_length(descricao) <= 1500),
  ADD COLUMN galeria text[] NOT NULL DEFAULT '{}' CHECK (cardinality(galeria) <= 12);

-- Só imagens no armazenamento público (um HTML ou SVG enviado rodaria no mesmo endereço do site).
UPDATE storage.buckets SET file_size_limit = 8388608,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']
WHERE id = 'midia';

CREATE TABLE public.cliente_codigos (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  telefone text NOT NULL,
  codigo_hash text NOT NULL,
  ip_hash text NOT NULL,
  enviado boolean NOT NULL,
  tentativas int NOT NULL DEFAULT 0,
  usado_em timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX cliente_codigos_tel_idx ON public.cliente_codigos (barbearia_id, telefone, id DESC);
CREATE INDEX cliente_codigos_ip_idx ON public.cliente_codigos (ip_hash, created_at);
REVOKE ALL ON public.cliente_codigos FROM anon, authenticated;
GRANT ALL ON public.cliente_codigos TO service_role;
ALTER TABLE public.cliente_codigos ENABLE ROW LEVEL SECURITY;

-- Registra o pedido. `enviar` só é verdadeiro para quem já é cliente; a resposta ao navegador não muda.
CREATE FUNCTION public.solicitar_codigo_cliente(_slug text, _telefone text, _codigo_hash text, _ip_hash text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_loja uuid; v_tel text := public.telefone_canonico(coalesce(_telefone, '')); v_enviar boolean;
  limite jsonb := jsonb_build_object('ok', false, 'codigo', 'limite', 'erro', 'Muitos pedidos de código. Espere um pouco e tente de novo.');
BEGIN
  SELECT id INTO v_loja FROM public.barbearias WHERE slug = _slug;
  IF v_loja IS NULL OR NOT public.telefone_valido(v_tel) THEN
    RETURN jsonb_build_object('ok', false, 'codigo', 'invalido', 'erro', 'Informe um WhatsApp válido com DDD.');
  END IF;
  DELETE FROM public.cliente_codigos WHERE created_at < now() - interval '1 day';
  IF EXISTS (SELECT 1 FROM public.cliente_codigos WHERE barbearia_id = v_loja AND telefone = v_tel AND created_at > now() - interval '60 seconds')
    OR (SELECT count(*) FROM public.cliente_codigos WHERE barbearia_id = v_loja AND telefone = v_tel AND created_at > now() - interval '1 hour') >= 5
    OR (SELECT count(*) FROM public.cliente_codigos WHERE ip_hash = _ip_hash AND created_at > now() - interval '1 hour') >= 10
  THEN RETURN limite; END IF;
  v_enviar := EXISTS (SELECT 1 FROM public.clientes WHERE barbearia_id = v_loja AND whatsapp = v_tel)
    -- Teto por estabelecimento: disparos em excesso derrubam o número do WhatsApp.
    AND (SELECT count(*) FROM public.cliente_codigos WHERE barbearia_id = v_loja AND enviado AND created_at > now() - interval '1 hour') < 30;
  INSERT INTO public.cliente_codigos (barbearia_id, telefone, codigo_hash, ip_hash, enviado)
  VALUES (v_loja, v_tel, _codigo_hash, _ip_hash, v_enviar);
  RETURN jsonb_build_object('ok', true, 'enviar', v_enviar, 'barbearia_id', v_loja, 'telefone', v_tel);
END; $$;

-- Vale o último código, por 10 minutos, uma vez e com até 5 tentativas.
CREATE FUNCTION public.confirmar_codigo_cliente(_slug text, _telefone text, _codigo_hash text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.cliente_codigos%ROWTYPE;
BEGIN
  SELECT x.* INTO c FROM public.cliente_codigos x JOIN public.barbearias b ON b.id = x.barbearia_id
  WHERE b.slug = _slug AND x.telefone = public.telefone_canonico(coalesce(_telefone, ''))
  ORDER BY x.id DESC LIMIT 1 FOR UPDATE OF x;
  IF NOT FOUND OR NOT c.enviado OR c.usado_em IS NOT NULL OR c.tentativas >= 5 OR c.created_at < now() - interval '10 minutes' THEN
    RETURN false;
  END IF;
  IF c.codigo_hash <> _codigo_hash THEN
    UPDATE public.cliente_codigos SET tentativas = tentativas + 1 WHERE id = c.id;
    RETURN false;
  END IF;
  UPDATE public.cliente_codigos SET usado_em = now() WHERE id = c.id;
  RETURN true;
END; $$;

-- Reservas do próprio telefone, com o link assinado só nas que ainda podem mudar.
CREATE FUNCTION public.reservas_do_cliente(_slug text, _telefone text, _segredo text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(jsonb_agg(r ORDER BY r.inicio DESC), '[]') FROM (
    SELECT a.id, a.inicio, a.status, a.total, coalesce(nullif(a.resumo, ''), s.nome) AS servico, a.servico_id, p.nome AS profissional,
      CASE WHEN a.status IN ('pendente', 'confirmado') AND a.inicio > now() THEN public.gerar_token_agendamento(a.id, _segredo) END AS token
    FROM public.agendamentos a
    JOIN public.barbearias b ON b.id = a.barbearia_id
    LEFT JOIN public.servicos s ON s.id = a.servico_id
    LEFT JOIN public.barbeiros p ON p.id = a.barbeiro_id
    WHERE b.slug = _slug AND a.inicio IS NOT NULL AND public.telefone_valido(_telefone)
      AND public.telefone_canonico(a.cliente_whatsapp) = public.telefone_canonico(_telefone)
    ORDER BY a.inicio DESC LIMIT 50
  ) r;
$$;

REVOKE ALL ON FUNCTION public.solicitar_codigo_cliente(text, text, text, text), public.confirmar_codigo_cliente(text, text, text),
  public.reservas_do_cliente(text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.solicitar_codigo_cliente(text, text, text, text), public.confirmar_codigo_cliente(text, text, text),
  public.reservas_do_cliente(text, text, text) TO service_role;

-- Página pública passa a receber a apresentação e as fotos.
CREATE OR REPLACE FUNCTION public.catalogo_publico(_slug text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT jsonb_build_object(
 'barbearia',jsonb_build_object('id',b.id,'nome',b.nome,'slug',b.slug,'logo',b.logo,'banner',b.banner,'cor_destaque',b.cor_destaque,'endereco',b.endereco,'whatsapp',b.whatsapp,'plano',b.plano,'fuso',b.fuso,'passo_grade',b.passo_grade,'antecedencia_min',b.antecedencia_min,'antecedencia_max_dias',b.antecedencia_max_dias,'prazo_cancelamento_min',b.prazo_cancelamento_min,'redes_sociais',b.redes_sociais,'fidelidade_ativa',b.fidelidade_ativa,'google_place_id',b.google_place_id,'localizacao_endereco',b.localizacao_endereco,'disponivel',public.acesso_barbearia(b.id)<>'leitura','cartao_presente_publico',b.cartao_presente_publico,'cartao_presente_valores',b.cartao_presente_valores,'segmento',b.segmento,'aniversario_publico',b.aniversario_publico,'descricao',b.descricao,'galeria',b.galeria),
 'barbeiros',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',x.id,'barbearia_id',x.barbearia_id,'nome',x.nome,'foto',x.foto,'especialidades',x.especialidades,'avaliacao',x.avaliacao,'horarios',x.horarios,'portfolio',x.portfolio) ORDER BY x.created_at) FROM public.barbeiros x WHERE x.barbearia_id=b.id AND x.ativo),'[]'),
 'servicos',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',x.id,'barbearia_id',x.barbearia_id,'nome',x.nome,'categoria',x.categoria,'duracao',x.duracao,'margem_min',x.margem_min,'preco',x.preco,'descricao',x.descricao,
    'variacoes',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',v.id,'nome',v.nome,'duracao',v.duracao,'preco',v.preco) ORDER BY v.ordem) FROM public.servico_variacoes v WHERE v.servico_id=x.id),'[]'),
    'adicionais',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',ad.id,'nome',ad.nome,'duracao',ad.duracao,'preco',ad.preco) ORDER BY ad.created_at) FROM public.servico_adicionais sa JOIN public.adicionais ad ON ad.id=sa.adicional_id WHERE sa.servico_id=x.id AND ad.ativo),'[]'),
    'inclui',COALESCE((SELECT jsonb_agg(s2.nome ORDER BY s2.nome) FROM public.combo_itens ci JOIN public.servicos s2 ON s2.id=ci.servico_id WHERE ci.combo_id=x.id),'[]')
  ) ORDER BY cat.ordem NULLS LAST, x.categoria, x.created_at) FROM public.servicos x LEFT JOIN public.servico_categorias cat ON cat.barbearia_id=x.barbearia_id AND cat.nome=x.categoria WHERE x.barbearia_id=b.id AND x.ativo AND x.online),'[]'),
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
