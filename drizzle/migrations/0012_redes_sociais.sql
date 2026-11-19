ALTER TABLE public.barbearias ADD COLUMN IF NOT EXISTS redes_sociais jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE OR REPLACE FUNCTION public.validar_redes_sociais() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE k text; v jsonb; url text;
BEGIN
  IF jsonb_typeof(NEW.redes_sociais) <> 'object' THEN RAISE EXCEPTION 'Redes sociais inválidas.'; END IF;
  FOR k, v IN SELECT * FROM jsonb_each(NEW.redes_sociais) LOOP
    IF k NOT IN ('instagram','facebook','tiktok','youtube','whatsapp','maps','site','outro') THEN
      RAISE EXCEPTION 'Rede social desconhecida: %', k; END IF;
    url := CASE WHEN k = 'outro' THEN v->>'url' ELSE v #>> '{}' END;
    IF url IS NULL OR url = '' THEN CONTINUE; END IF;
    IF length(url) > 500 OR url !~* '^https://[a-z0-9.-]+\.[a-z]{2,}(/[^\s<>"]*)?$' THEN
      RAISE EXCEPTION 'Link inválido em %. Use um endereço que comece com https://', k; END IF;
    IF k = 'outro' AND (coalesce(v->>'nome','') = '' OR length(v->>'nome') > 40) THEN
      RAISE EXCEPTION 'Informe um nome (até 40 letras) para o link "Outro".'; END IF;
  END LOOP;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS barbearias_validar_redes ON public.barbearias;
CREATE TRIGGER barbearias_validar_redes BEFORE INSERT OR UPDATE OF redes_sociais ON public.barbearias
  FOR EACH ROW EXECUTE FUNCTION public.validar_redes_sociais();

CREATE OR REPLACE FUNCTION public.catalogo_publico(_slug text)
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
  SELECT jsonb_build_object(
    'barbearia', jsonb_build_object('id', b.id, 'nome', b.nome, 'slug', b.slug, 'logo', b.logo,
       'banner', b.banner, 'cor_destaque', b.cor_destaque, 'endereco', b.endereco,
       'whatsapp', b.whatsapp, 'plano', b.plano, 'fuso', b.fuso, 'passo_grade', b.passo_grade,
       'antecedencia_min', b.antecedencia_min, 'antecedencia_max_dias', b.antecedencia_max_dias,
       'prazo_cancelamento_min', b.prazo_cancelamento_min, 'redes_sociais', b.redes_sociais,
       'disponivel', public.acesso_barbearia(b.id) <> 'leitura'),
    'barbeiros', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', x.id, 'barbearia_id', x.barbearia_id,
       'nome', x.nome, 'foto', x.foto, 'especialidades', x.especialidades, 'avaliacao', x.avaliacao,
       'horarios', x.horarios, 'portfolio', x.portfolio) ORDER BY x.created_at)
       FROM public.barbeiros x WHERE x.barbearia_id = b.id AND x.ativo), '[]'),
    'servicos', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', x.id, 'barbearia_id', x.barbearia_id,
       'nome', x.nome, 'categoria', x.categoria, 'duracao', x.duracao, 'margem_min', x.margem_min, 'preco', x.preco) ORDER BY x.created_at)
       FROM public.servicos x WHERE x.barbearia_id = b.id), '[]'),
    'barbeiro_servicos', COALESCE((SELECT jsonb_agg(jsonb_build_object('barbeiro_id', x.barbeiro_id, 'servico_id', x.servico_id, 'preco', x.preco))
       FROM public.barbeiro_servicos x WHERE x.barbearia_id = b.id), '[]'),
    'produtos', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', x.id, 'barbearia_id', x.barbearia_id,
       'nome', x.nome, 'foto', x.foto, 'descricao', x.descricao, 'preco', x.preco, 'estoque', x.estoque,
       'comissao_barbeiro', 0, 'servicos_relacionados', x.servicos_relacionados) ORDER BY x.created_at)
       FROM public.produtos x WHERE x.barbearia_id = b.id), '[]'),
    'horarios', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', x.id, 'barbearia_id', x.barbearia_id,
       'dia_semana', x.dia_semana, 'inicio', x.inicio, 'fim', x.fim, 'intervalo', x.intervalo, 'ativo', x.ativo))
       FROM public.horarios x WHERE x.barbearia_id = b.id), '[]'),
    'bloqueios', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', x.id, 'barbearia_id', x.barbearia_id,
       'data', x.data, 'hora', x.hora, 'motivo', ''))
       FROM public.bloqueios x WHERE x.barbearia_id = b.id
         AND x.data >= to_char((now() AT TIME ZONE b.fuso)::date, 'YYYY-MM-DD')), '[]')
  )
  FROM public.barbearias b WHERE b.slug = _slug;
$function$;