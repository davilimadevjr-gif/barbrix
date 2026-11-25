CREATE OR REPLACE FUNCTION public._proximo_aniversario(_aniv date, _hoje date) RETURNS integer LANGUAGE sql IMMUTABLE AS $$
  WITH y AS (SELECT extract(year FROM _hoje)::int a),
  d AS (SELECT make_date(y.a, extract(month FROM _aniv)::int,
          CASE WHEN extract(month FROM _aniv)=2 AND extract(day FROM _aniv)=29 AND NOT ((y.a%4=0 AND y.a%100<>0) OR y.a%400=0) THEN 28 ELSE extract(day FROM _aniv)::int END) dt,
        make_date(y.a+1, extract(month FROM _aniv)::int,
          CASE WHEN extract(month FROM _aniv)=2 AND extract(day FROM _aniv)=29 AND NOT (((y.a+1)%4=0 AND (y.a+1)%100<>0) OR (y.a+1)%400=0) THEN 28 ELSE extract(day FROM _aniv)::int END) prox
        FROM y)
  SELECT CASE WHEN d.dt >= _hoje THEN d.dt - _hoje ELSE d.prox - _hoje END FROM d;
$$;

CREATE OR REPLACE FUNCTION public.aniversariantes(_periodo text DEFAULT 'semana')
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  WITH b AS (SELECT b.*, (now() AT TIME ZONE b.fuso)::date hoje FROM public.barbearias b WHERE b.owner_id=auth.uid() LIMIT 1),
  c AS (SELECT c.*, b.hoje, b.fidelidade_ativa fa, b.id bid FROM b JOIN public.clientes c ON c.barbearia_id=b.id),
  l2 AS (SELECT c.*, public._proximo_aniversario(c.aniversario, c.hoje) dias FROM c WHERE c.aniversario IS NOT NULL)
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM c),
    'com_aniversario', (SELECT count(*) FROM c WHERE c.aniversario IS NOT NULL),
    'lista', coalesce((SELECT jsonb_agg(jsonb_build_object(
        'cliente_id', l2.id, 'nome', l2.nome, 'whatsapp', l2.whatsapp, 'dia', to_char(l2.aniversario,'DD/MM'), 'dias', l2.dias,
        'origem', l2.aniversario_origem, 'optout', l2.optout,
        'profissional', (SELECT x.nome FROM public.agendamentos a JOIN public.barbeiros x ON x.id=a.barbeiro_id WHERE a.barbearia_id=l2.bid AND a.cliente_whatsapp=l2.whatsapp AND a.status='concluido' ORDER BY a.inicio DESC LIMIT 1),
        'pontos', CASE WHEN l2.fa THEN (SELECT p.saldo FROM public.fidelidade_pontos(l2.bid, l2.whatsapp) p) END
      ) ORDER BY l2.dias, l2.nome)
      FROM l2 WHERE CASE _periodo WHEN 'hoje' THEN l2.dias=0
        WHEN 'mes' THEN extract(month FROM l2.aniversario)=extract(month FROM l2.hoje)
        ELSE l2.dias BETWEEN 0 AND 6 END), '[]'::jsonb))
  FROM b;
$$;
REVOKE ALL ON FUNCTION public.aniversariantes(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aniversariantes(text) TO authenticated, service_role;
