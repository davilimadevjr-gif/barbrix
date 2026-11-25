CREATE OR REPLACE FUNCTION public.fidelidade_publica(_slug text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT jsonb_build_object('ativa', b.fidelidade_ativa, 'meta', b.fidelidade_meta, 'recompensa', b.fidelidade_recompensa,
    'consulta_whatsapp', w.barbearia_id IS NOT NULL,
    'numero', CASE WHEN w.barbearia_id IS NOT NULL THEN regexp_replace(coalesce(nullif(w.numero_exibicao,''), b.whatsapp), '\D', '', 'g') END)
  FROM public.barbearias b
  LEFT JOIN public.whatsapp_config w ON w.barbearia_id=b.id AND w.ativo
  WHERE b.slug=_slug AND b.fidelidade_ativa;
$$;
REVOKE ALL ON FUNCTION public.fidelidade_publica(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fidelidade_publica(text) TO anon, authenticated, service_role;
