CREATE OR REPLACE FUNCTION public.horarios_ocupados(_barbearia_id uuid, _data text)
RETURNS text[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(array_agg(substring(a.data_hora from 12 for 5)), '{}')
  FROM public.agendamentos a
  WHERE a.barbearia_id = _barbearia_id
    AND a.status <> 'cancelado'
    AND a.data_hora LIKE _data || '%';
$$;
GRANT EXECUTE ON FUNCTION public.horarios_ocupados(uuid, text) TO anon, authenticated;