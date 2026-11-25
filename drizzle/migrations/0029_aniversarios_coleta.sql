ALTER TABLE public.clientes ADD COLUMN IF NOT EXISTS aniversario_origem text CHECK (aniversario_origem IN ('equipe','cliente','whatsapp'));
UPDATE public.clientes SET aniversario_origem='equipe' WHERE aniversario IS NOT NULL AND aniversario_origem IS NULL;

CREATE OR REPLACE FUNCTION public.clientes_aniversario_origem() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
  IF NEW.aniversario IS NULL THEN NEW.aniversario_origem := NULL;
  ELSIF TG_OP='INSERT' OR NEW.aniversario IS DISTINCT FROM OLD.aniversario THEN
    NEW.aniversario_origem := coalesce(nullif(current_setting('app.aniv_origem', true), ''), 'equipe');
  ELSE NEW.aniversario_origem := OLD.aniversario_origem;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS clientes_aniversario_origem ON public.clientes;
CREATE TRIGGER clientes_aniversario_origem BEFORE INSERT OR UPDATE ON public.clientes FOR EACH ROW EXECUTE FUNCTION public.clientes_aniversario_origem();

CREATE OR REPLACE FUNCTION public._data_aniversario(_dia integer, _mes integer) RETURNS date LANGUAGE plpgsql IMMUTABLE AS $$
BEGIN
  RETURN make_date(2000, _mes, _dia);
EXCEPTION WHEN others THEN RAISE EXCEPTION 'Data de aniversário inválida.';
END $$;

-- Página pública: exige o link assinado de um agendamento; grava só se ainda não houver data.
CREATE OR REPLACE FUNCTION public.aniversario_por_token(_token text, _segredo text, _dia integer, _mes integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE ag uuid; d date; n integer;
BEGIN
  d := public._data_aniversario(_dia, _mes);
  ag := public._verificar_token(_token, _segredo);
  IF ag IS NULL THEN RAISE EXCEPTION 'Link inválido ou expirado.'; END IF;
  PERFORM set_config('app.aniv_origem', 'cliente', true);
  UPDATE public.clientes c SET aniversario=d FROM public.agendamentos a
   WHERE a.id=ag AND c.barbearia_id=a.barbearia_id AND c.whatsapp=a.cliente_whatsapp AND c.aniversario IS NULL;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n > 0;
END $$;
REVOKE ALL ON FUNCTION public.aniversario_por_token(text,text,integer,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.aniversario_por_token(text,text,integer,integer) TO service_role;

-- WhatsApp: o número é comprovado pela Meta, então pode corrigir a data.
CREATE OR REPLACE FUNCTION public.ia_definir_aniversario(_barbearia_id uuid, _telefone text, _dia integer, _mes integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE d date; n integer;
BEGIN
  d := public._data_aniversario(_dia, _mes);
  PERFORM set_config('app.aniv_origem', 'whatsapp', true);
  UPDATE public.clientes SET aniversario=d WHERE barbearia_id=_barbearia_id AND whatsapp=public.telefone_canonico(_telefone);
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n > 0;
END $$;
REVOKE ALL ON FUNCTION public.ia_definir_aniversario(uuid,text,integer,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ia_definir_aniversario(uuid,text,integer,integer) TO service_role;

-- Painel: aniversariantes do período no fuso do estabelecimento + cobertura.
CREATE OR REPLACE FUNCTION public.aniversariantes(_periodo text DEFAULT 'semana')
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  WITH b AS (SELECT b.*, (now() AT TIME ZONE b.fuso)::date hoje FROM public.barbearias b WHERE b.owner_id=auth.uid() LIMIT 1),
  c AS (
    SELECT c.*, b.hoje, b.fidelidade_ativa fa, b.id bid,
      (make_date(extract(year FROM b.hoje)::int, 1, 1) + (c.aniversario - make_date(2000,1,1))) - b.hoje AS ate0
    FROM b JOIN public.clientes c ON c.barbearia_id=b.id
  ),
  l AS (
    SELECT c.*, CASE WHEN extract(month FROM c.aniversario)=2 AND extract(day FROM c.aniversario)=29 AND NOT (extract(year FROM c.hoje)::int % 4 = 0) THEN c.ate0 - 1 ELSE c.ate0 END ate FROM c WHERE c.aniversario IS NOT NULL
  ),
  l2 AS (SELECT l.*, CASE WHEN l.ate < 0 THEN l.ate + (make_date(extract(year FROM l.hoje)::int + 1,1,1) - make_date(extract(year FROM l.hoje)::int,1,1)) ELSE l.ate END dias FROM l)
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM c),
    'com_aniversario', (SELECT count(*) FROM c WHERE c.aniversario IS NOT NULL),
    'lista', coalesce((SELECT jsonb_agg(jsonb_build_object(
        'cliente_id', l2.id, 'nome', l2.nome, 'whatsapp', l2.whatsapp, 'dia', to_char(l2.aniversario,'DD/MM'), 'dias', l2.dias,
        'origem', l2.aniversario_origem, 'optout', l2.optout,
        'profissional', (SELECT x.nome FROM public.agendamentos a JOIN public.barbeiros x ON x.id=a.barbeiro_id WHERE a.barbearia_id=l2.bid AND a.cliente_whatsapp=l2.whatsapp AND a.status='concluido' ORDER BY a.inicio DESC LIMIT 1),
        'pontos', CASE WHEN l2.fa THEN (SELECT p.saldo FROM public.fidelidade_pontos(l2.bid, l2.whatsapp) p) END
      ) ORDER BY l2.dias, l2.nome)
      FROM l2 WHERE CASE _periodo WHEN 'hoje' THEN l2.dias=0 WHEN 'mes' THEN extract(month FROM l2.aniversario)=extract(month FROM l2.hoje) ELSE l2.dias BETWEEN 0 AND 6 END), '[]'::jsonb))
  FROM b;
$$;
REVOKE ALL ON FUNCTION public.aniversariantes(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aniversariantes(text) TO authenticated, service_role;
