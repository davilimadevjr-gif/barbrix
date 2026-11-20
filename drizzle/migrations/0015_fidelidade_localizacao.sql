ALTER TABLE public.barbearias ADD COLUMN IF NOT EXISTS fidelidade_ativa boolean NOT NULL DEFAULT false;
ALTER TABLE public.barbearias ADD COLUMN IF NOT EXISTS fidelidade_inicio timestamptz;
ALTER TABLE public.barbearias ADD COLUMN IF NOT EXISTS google_place_id text;
ALTER TABLE public.barbearias ADD COLUMN IF NOT EXISTS localizacao_endereco text;
COMMENT ON COLUMN public.barbearias.google_place_id IS 'Identificador Google do endereço; coordenadas e conteúdo Google não são armazenados permanentemente.';
CREATE OR REPLACE FUNCTION public.validar_fidelidade_localizacao() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF TG_OP='UPDATE' THEN NEW.fidelidade_inicio := OLD.fidelidade_inicio; END IF;
 IF NEW.fidelidade_ativa AND NEW.fidelidade_inicio IS NULL THEN NEW.fidelidade_inicio := now(); END IF;
 IF NEW.google_place_id IS NOT NULL AND (length(NEW.google_place_id)>300 OR NEW.google_place_id !~ '^[A-Za-z0-9_-]+$') THEN RAISE EXCEPTION 'Localização inválida.'; END IF;
 IF TG_OP='UPDATE' AND NEW.endereco IS DISTINCT FROM OLD.endereco AND NEW.google_place_id IS NOT DISTINCT FROM OLD.google_place_id THEN NEW.google_place_id:=NULL; NEW.localizacao_endereco:=NULL; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER barbearias_fidelidade_localizacao BEFORE INSERT OR UPDATE ON public.barbearias FOR EACH ROW EXECUTE FUNCTION public.validar_fidelidade_localizacao();
CREATE OR REPLACE FUNCTION public.painel_fidelidade() RETURNS TABLE(cliente_id uuid,nome text,whatsapp text,pontos bigint) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT c.id,c.nome,c.whatsapp,count(a.id)
 FROM public.barbearias b JOIN public.clientes c ON c.barbearia_id=b.id
 LEFT JOIN public.agendamentos a ON a.barbearia_id=b.id AND a.cliente_whatsapp=c.whatsapp AND c.whatsapp<>'' AND a.status='concluido' AND a.inicio>=b.fidelidade_inicio
 WHERE b.owner_id=auth.uid() AND b.fidelidade_ativa
 GROUP BY c.id,c.nome,c.whatsapp ORDER BY count(a.id) DESC,c.nome;
$$;
REVOKE ALL ON FUNCTION public.painel_fidelidade() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.painel_fidelidade() TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.configurar_fidelidade(_ativa boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Entre na sua conta.'; END IF;
 UPDATE public.barbearias SET fidelidade_ativa=_ativa WHERE owner_id=auth.uid();
 IF NOT FOUND THEN RAISE EXCEPTION 'Barbearia não encontrada.'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.configurar_fidelidade(boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.configurar_fidelidade(boolean) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.catalogo_publico(_slug text) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $function$
 SELECT jsonb_build_object(
 'barbearia',jsonb_build_object('id',b.id,'nome',b.nome,'slug',b.slug,'logo',b.logo,'banner',b.banner,'cor_destaque',b.cor_destaque,'endereco',b.endereco,'whatsapp',b.whatsapp,'plano',b.plano,'fuso',b.fuso,'passo_grade',b.passo_grade,'antecedencia_min',b.antecedencia_min,'antecedencia_max_dias',b.antecedencia_max_dias,'prazo_cancelamento_min',b.prazo_cancelamento_min,'redes_sociais',b.redes_sociais,'fidelidade_ativa',b.fidelidade_ativa,'google_place_id',b.google_place_id,'localizacao_endereco',b.localizacao_endereco,'disponivel',public.acesso_barbearia(b.id)<>'leitura'),
 'barbeiros',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',x.id,'barbearia_id',x.barbearia_id,'nome',x.nome,'foto',x.foto,'especialidades',x.especialidades,'avaliacao',x.avaliacao,'horarios',x.horarios,'portfolio',x.portfolio) ORDER BY x.created_at) FROM public.barbeiros x WHERE x.barbearia_id=b.id AND x.ativo),'[]'),
 'servicos',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',x.id,'barbearia_id',x.barbearia_id,'nome',x.nome,'categoria',x.categoria,'duracao',x.duracao,'margem_min',x.margem_min,'preco',x.preco) ORDER BY x.created_at) FROM public.servicos x WHERE x.barbearia_id=b.id),'[]'),
 'barbeiro_servicos',COALESCE((SELECT jsonb_agg(jsonb_build_object('barbeiro_id',x.barbeiro_id,'servico_id',x.servico_id,'preco',x.preco)) FROM public.barbeiro_servicos x WHERE x.barbearia_id=b.id),'[]'),
 'produtos',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',x.id,'barbearia_id',x.barbearia_id,'nome',x.nome,'foto',x.foto,'descricao',x.descricao,'preco',x.preco,'estoque',x.estoque,'comissao_barbeiro',0,'servicos_relacionados',x.servicos_relacionados) ORDER BY x.created_at) FROM public.produtos x WHERE x.barbearia_id=b.id),'[]'),
 'horarios',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',x.id,'barbearia_id',x.barbearia_id,'dia_semana',x.dia_semana,'inicio',x.inicio,'fim',x.fim,'intervalo',x.intervalo,'ativo',x.ativo)) FROM public.horarios x WHERE x.barbearia_id=b.id),'[]'),
 'bloqueios',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',x.id,'barbearia_id',x.barbearia_id,'data',x.data,'hora',x.hora,'motivo','')) FROM public.bloqueios x WHERE x.barbearia_id=b.id AND x.data>=to_char((now() AT TIME ZONE b.fuso)::date,'YYYY-MM-DD')),'[]'))
 FROM public.barbearias b WHERE b.slug=_slug;
$function$;