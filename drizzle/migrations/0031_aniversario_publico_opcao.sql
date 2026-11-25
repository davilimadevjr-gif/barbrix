ALTER TABLE public.barbearias ADD COLUMN IF NOT EXISTS aniversario_publico boolean NOT NULL DEFAULT true;

CREATE OR REPLACE FUNCTION public.catalogo_publico(_slug text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT jsonb_build_object(
 'barbearia',jsonb_build_object('id',b.id,'nome',b.nome,'slug',b.slug,'logo',b.logo,'banner',b.banner,'cor_destaque',b.cor_destaque,'endereco',b.endereco,'whatsapp',b.whatsapp,'plano',b.plano,'fuso',b.fuso,'passo_grade',b.passo_grade,'antecedencia_min',b.antecedencia_min,'antecedencia_max_dias',b.antecedencia_max_dias,'prazo_cancelamento_min',b.prazo_cancelamento_min,'redes_sociais',b.redes_sociais,'fidelidade_ativa',b.fidelidade_ativa,'google_place_id',b.google_place_id,'localizacao_endereco',b.localizacao_endereco,'disponivel',public.acesso_barbearia(b.id)<>'leitura','cartao_presente_publico',b.cartao_presente_publico,'cartao_presente_valores',b.cartao_presente_valores,'segmento',b.segmento,'aniversario_publico',b.aniversario_publico),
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

CREATE OR REPLACE FUNCTION public.aniversario_por_token(_token text, _segredo text, _dia integer, _mes integer)
 RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE ag uuid; d date; n integer;
BEGIN
  d := public._data_aniversario(_dia, _mes);
  ag := public._verificar_token(_token, _segredo);
  IF ag IS NULL THEN RAISE EXCEPTION 'Link inválido ou expirado.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.agendamentos a JOIN public.barbearias b ON b.id=a.barbearia_id WHERE a.id=ag AND b.aniversario_publico) THEN
    RAISE EXCEPTION 'Coleta de aniversário desativada.';
  END IF;
  PERFORM set_config('app.aniv_origem', 'cliente', true);
  UPDATE public.clientes c SET aniversario=d FROM public.agendamentos a
   WHERE a.id=ag AND c.barbearia_id=a.barbearia_id AND c.whatsapp=a.cliente_whatsapp AND c.aniversario IS NULL;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n > 0;
END $function$;

CREATE OR REPLACE FUNCTION public.aniversario_pendente_por_token(_token text, _segredo text)
 RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE ag uuid;
BEGIN
  ag := public._verificar_token(_token, _segredo);
  IF ag IS NULL THEN RETURN false; END IF;
  RETURN EXISTS (
    SELECT 1 FROM public.agendamentos a JOIN public.barbearias b ON b.id=a.barbearia_id
    WHERE a.id=ag AND b.aniversario_publico
      AND NOT EXISTS (SELECT 1 FROM public.clientes c WHERE c.barbearia_id=a.barbearia_id AND c.whatsapp=a.cliente_whatsapp AND c.aniversario IS NOT NULL));
END $function$;
REVOKE ALL ON FUNCTION public.aniversario_pendente_por_token(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.aniversario_pendente_por_token(text, text) TO service_role;