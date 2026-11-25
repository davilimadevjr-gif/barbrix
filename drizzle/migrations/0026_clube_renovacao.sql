ALTER TABLE public.clube_vendas ADD COLUMN IF NOT EXISTS renovacao_de uuid REFERENCES public.clube_vendas(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION public.renovar_clube_venda(_venda uuid, _forma text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v public.clube_vendas; hoje date; ini date; novo uuid;
BEGIN
  SELECT * INTO v FROM public.clube_vendas WHERE id = _venda;
  IF NOT FOUND OR NOT public.owns_barbearia(v.barbearia_id) THEN RAISE EXCEPTION 'Venda não encontrada.'; END IF;
  IF v.plano_id IS NULL THEN RAISE EXCEPTION 'O plano desta venda foi excluído.'; END IF;
  IF EXISTS (SELECT 1 FROM public.clube_vendas WHERE renovacao_de = v.id AND status = 'ativo') THEN RAISE EXCEPTION 'Esta venda já foi renovada.'; END IF;
  hoje := (now() AT TIME ZONE (SELECT fuso FROM public.barbearias WHERE id = v.barbearia_id))::date;
  ini := greatest(hoje, coalesce(v.validade + 1, hoje));
  INSERT INTO public.clube_vendas (barbearia_id, plano_id, cliente_id, cliente_nome, forma_pagamento, inicio, renovacao_de)
  VALUES (v.barbearia_id, v.plano_id, v.cliente_id, v.cliente_nome, nullif(_forma, ''), ini, v.id)
  RETURNING id INTO novo;
  RETURN novo;
END $$;
REVOKE ALL ON FUNCTION public.renovar_clube_venda(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.renovar_clube_venda(uuid, text) TO authenticated;