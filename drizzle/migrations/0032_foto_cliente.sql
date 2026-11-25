ALTER TABLE public.clientes ADD COLUMN IF NOT EXISTS foto text;
ALTER TABLE public.barbearias ADD COLUMN IF NOT EXISTS foto_cliente_publica boolean NOT NULL DEFAULT true;

CREATE OR REPLACE FUNCTION public.foto_cliente_contexto(_token text, _segredo text)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE ag uuid; r jsonb;
BEGIN
  ag := public._verificar_token(_token, _segredo);
  IF ag IS NULL THEN RETURN NULL; END IF;
  SELECT jsonb_build_object('barbearia_id',a.barbearia_id,'cliente_id',c.id,'foto',c.foto,'ativo',b.foto_cliente_publica,'nome',c.nome)
    INTO r
    FROM public.agendamentos a JOIN public.barbearias b ON b.id=a.barbearia_id
    LEFT JOIN public.clientes c ON c.barbearia_id=a.barbearia_id AND c.whatsapp=a.cliente_whatsapp
   WHERE a.id=ag;
  RETURN r;
END $function$;
REVOKE ALL ON FUNCTION public.foto_cliente_contexto(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.foto_cliente_contexto(text, text) TO service_role;

CREATE OR REPLACE FUNCTION public.foto_cliente_por_token(_token text, _segredo text, _caminho text)
 RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE ag uuid; bid uuid; cid uuid; antiga text; ativo boolean;
BEGIN
  ag := public._verificar_token(_token, _segredo);
  IF ag IS NULL THEN RAISE EXCEPTION 'Link inválido ou expirado.'; END IF;
  SELECT a.barbearia_id, c.id, c.foto, b.foto_cliente_publica INTO bid, cid, antiga, ativo
    FROM public.agendamentos a JOIN public.barbearias b ON b.id=a.barbearia_id
    JOIN public.clientes c ON c.barbearia_id=a.barbearia_id AND c.whatsapp=a.cliente_whatsapp
   WHERE a.id=ag;
  IF cid IS NULL THEN RAISE EXCEPTION 'Cliente não encontrado.'; END IF;
  IF NOT ativo THEN RAISE EXCEPTION 'Envio de foto desativado.'; END IF;
  IF _caminho IS NOT NULL AND _caminho NOT LIKE bid::text || '/' || cid::text || '/%' THEN
    RAISE EXCEPTION 'Caminho inválido.';
  END IF;
  UPDATE public.clientes SET foto=_caminho WHERE id=cid;
  RETURN antiga;
END $function$;
REVOKE ALL ON FUNCTION public.foto_cliente_por_token(text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.foto_cliente_por_token(text, text, text) TO service_role;

DROP POLICY IF EXISTS "clientes_fotos_equipe_le" ON storage.objects;
CREATE POLICY "clientes_fotos_equipe_le" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id='clientes-fotos' AND public.owns_barbearia(((storage.foldername(name))[1])::uuid));
DROP POLICY IF EXISTS "clientes_fotos_equipe_apaga" ON storage.objects;
CREATE POLICY "clientes_fotos_equipe_apaga" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id='clientes-fotos' AND public.owns_barbearia(((storage.foldername(name))[1])::uuid));