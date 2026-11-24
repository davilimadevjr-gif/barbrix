ALTER TABLE public.barbearias ADD COLUMN IF NOT EXISTS cartao_presente_publico boolean NOT NULL DEFAULT false;
ALTER TABLE public.barbearias ADD COLUMN IF NOT EXISTS cartao_presente_valores numeric[] NOT NULL DEFAULT '{50,100,150}';

CREATE OR REPLACE FUNCTION public.configurar_cartao_presente(_ativo boolean, _valores numeric[])
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF _valores IS NULL OR cardinality(_valores) = 0 OR cardinality(_valores) > 6 OR EXISTS (SELECT 1 FROM unnest(_valores) v WHERE v <= 0 OR v > 10000) THEN
    RAISE EXCEPTION 'Informe de 1 a 6 valores entre R$1 e R$10.000.';
  END IF;
  UPDATE public.barbearias SET cartao_presente_publico = _ativo, cartao_presente_valores = _valores WHERE owner_id = auth.uid();
  IF NOT FOUND THEN RAISE EXCEPTION 'Barbearia não encontrada.'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.configurar_cartao_presente(boolean, numeric[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.configurar_cartao_presente(boolean, numeric[]) TO authenticated;

CREATE OR REPLACE FUNCTION public.catalogo_publico(_slug text) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $function$
 SELECT jsonb_build_object(
 'barbearia',jsonb_build_object('id',b.id,'nome',b.nome,'slug',b.slug,'logo',b.logo,'banner',b.banner,'cor_destaque',b.cor_destaque,'endereco',b.endereco,'whatsapp',b.whatsapp,'plano',b.plano,'fuso',b.fuso,'passo_grade',b.passo_grade,'antecedencia_min',b.antecedencia_min,'antecedencia_max_dias',b.antecedencia_max_dias,'prazo_cancelamento_min',b.prazo_cancelamento_min,'redes_sociais',b.redes_sociais,'fidelidade_ativa',b.fidelidade_ativa,'google_place_id',b.google_place_id,'localizacao_endereco',b.localizacao_endereco,'disponivel',public.acesso_barbearia(b.id)<>'leitura','cartao_presente_publico',b.cartao_presente_publico,'cartao_presente_valores',b.cartao_presente_valores),
 'barbeiros',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',x.id,'barbearia_id',x.barbearia_id,'nome',x.nome,'foto',x.foto,'especialidades',x.especialidades,'avaliacao',x.avaliacao,'horarios',x.horarios,'portfolio',x.portfolio) ORDER BY x.created_at) FROM public.barbeiros x WHERE x.barbearia_id=b.id AND x.ativo),'[]'),
 'servicos',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',x.id,'barbearia_id',x.barbearia_id,'nome',x.nome,'categoria',x.categoria,'duracao',x.duracao,'margem_min',x.margem_min,'preco',x.preco) ORDER BY x.created_at) FROM public.servicos x WHERE x.barbearia_id=b.id),'[]'),
 'barbeiro_servicos',COALESCE((SELECT jsonb_agg(jsonb_build_object('barbeiro_id',x.barbeiro_id,'servico_id',x.servico_id,'preco',x.preco)) FROM public.barbeiro_servicos x WHERE x.barbearia_id=b.id),'[]'),
 'produtos',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',x.id,'barbearia_id',x.barbearia_id,'nome',x.nome,'foto',x.foto,'descricao',x.descricao,'preco',x.preco,'estoque',x.estoque,'comissao_barbeiro',0,'servicos_relacionados',x.servicos_relacionados) ORDER BY x.created_at) FROM public.produtos x WHERE x.barbearia_id=b.id),'[]'),
 'horarios',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',x.id,'barbearia_id',x.barbearia_id,'dia_semana',x.dia_semana,'inicio',x.inicio,'fim',x.fim,'intervalo',x.intervalo,'ativo',x.ativo)) FROM public.horarios x WHERE x.barbearia_id=b.id),'[]'),
 'bloqueios',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',x.id,'barbearia_id',x.barbearia_id,'data',x.data,'hora',x.hora,'motivo','')) FROM public.bloqueios x WHERE x.barbearia_id=b.id AND x.data>=to_char((now() AT TIME ZONE b.fuso)::date,'YYYY-MM-DD')),'[]'),
 'planos',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',p.id,'tipo',p.tipo,'nome',p.nome,'descricao',p.descricao,'preco',p.preco,'duracao_dias',p.duracao_dias,
    'servicos',COALESCE((SELECT jsonb_agg(jsonb_build_object('servico_id',s.servico_id,'nome',sv.nome,'quantidade',s.quantidade)) FROM public.clube_plano_servicos s JOIN public.servicos sv ON sv.id=s.servico_id WHERE s.plano_id=p.id),'[]')) ORDER BY p.preco)
   FROM public.clube_planos p WHERE p.barbearia_id=b.id AND p.ativo),'[]'))
 FROM public.barbearias b WHERE b.slug=_slug;
$function$;