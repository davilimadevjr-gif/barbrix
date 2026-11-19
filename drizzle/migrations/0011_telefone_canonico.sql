CREATE OR REPLACE FUNCTION public.telefone_canonico(_tel text)
RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path = public AS $$
DECLARE d text := regexp_replace(coalesce(_tel, ''), '\D', '', 'g');
  internacional boolean := btrim(coalesce(_tel, '')) ~ '^(\+|00)';
BEGIN
  IF btrim(coalesce(_tel, '')) ~ '^00' THEN d := substr(d, 3); END IF;
  IF NOT internacional AND d !~ '^55' AND length(d) IN (10, 11) THEN d := '55' || d; END IF;
  IF d ~ '^55' AND length(d) = 12 AND substr(d, 5, 1) IN ('6','7','8','9') THEN
    d := substr(d, 1, 4) || '9' || substr(d, 5);
  END IF;
  RETURN d;
END $$;

CREATE OR REPLACE FUNCTION public.telefone_valido(_tel text)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path = public AS $$
DECLARE d text := public.telefone_canonico(_tel);
BEGIN
  IF d ~ '^55' AND length(d) IN (12, 13) THEN
    RETURN substr(d, 3, 1) <> '0' AND substr(d, 4, 1) <> '0'
      AND ((length(d) = 12 AND substr(d, 5, 1) IN ('2','3','4','5'))
        OR (length(d) = 13 AND substr(d, 5, 1) = '9'));
  END IF;
  IF d ~ '^55' THEN RETURN false; END IF;
  RETURN length(d) BETWEEN 8 AND 15 AND d !~ '^0';
END $$;

GRANT EXECUTE ON FUNCTION public.telefone_canonico(text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.telefone_valido(text) TO anon, authenticated, service_role;

ALTER TABLE public.conversas ADD COLUMN IF NOT EXISTS wa_id text;
UPDATE public.conversas SET wa_id = regexp_replace(telefone, '\D', '', 'g') WHERE wa_id IS NULL AND canal = 'whatsapp';

UPDATE public.clientes SET whatsapp = public.telefone_canonico(whatsapp) WHERE whatsapp <> '' AND whatsapp <> public.telefone_canonico(whatsapp);
UPDATE public.agendamentos SET cliente_whatsapp = public.telefone_canonico(cliente_whatsapp) WHERE cliente_whatsapp <> '' AND cliente_whatsapp <> public.telefone_canonico(cliente_whatsapp);
UPDATE public.conversas SET telefone = public.telefone_canonico(telefone) WHERE telefone <> public.telefone_canonico(telefone);

CREATE OR REPLACE FUNCTION public.telefone_normalizar_trg()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_TABLE_NAME = 'clientes' THEN
    NEW.whatsapp := public.telefone_canonico(NEW.whatsapp);
    IF NEW.whatsapp <> '' AND NOT public.telefone_valido(NEW.whatsapp) THEN
      RAISE EXCEPTION 'Telefone inválido. Use DDD + número, ex.: (85) 99968-3515.' USING ERRCODE = '22023';
    END IF;
  ELSIF TG_TABLE_NAME = 'agendamentos' THEN
    NEW.cliente_whatsapp := public.telefone_canonico(NEW.cliente_whatsapp);
  ELSIF TG_TABLE_NAME = 'conversas' THEN
    NEW.telefone := public.telefone_canonico(NEW.telefone);
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS clientes_telefone_canonico ON public.clientes;
CREATE TRIGGER clientes_telefone_canonico BEFORE INSERT OR UPDATE OF whatsapp ON public.clientes
  FOR EACH ROW EXECUTE FUNCTION public.telefone_normalizar_trg();
DROP TRIGGER IF EXISTS agendamentos_telefone_canonico ON public.agendamentos;
CREATE TRIGGER agendamentos_telefone_canonico BEFORE INSERT OR UPDATE OF cliente_whatsapp ON public.agendamentos
  FOR EACH ROW EXECUTE FUNCTION public.telefone_normalizar_trg();
DROP TRIGGER IF EXISTS conversas_telefone_canonico ON public.conversas;
CREATE TRIGGER conversas_telefone_canonico BEFORE INSERT OR UPDATE OF telefone ON public.conversas
  FOR EACH ROW EXECUTE FUNCTION public.telefone_normalizar_trg();

CREATE UNIQUE INDEX IF NOT EXISTS clientes_barbearia_telefone_uniq
  ON public.clientes (barbearia_id, whatsapp) WHERE whatsapp <> '';

CREATE OR REPLACE FUNCTION public.sync_cliente()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE existente uuid; v_tel text := public.telefone_canonico(NEW.cliente_whatsapp);
BEGIN
  IF v_tel <> '' THEN
    SELECT id INTO existente FROM public.clientes WHERE barbearia_id = NEW.barbearia_id AND whatsapp = v_tel LIMIT 1;
  END IF;
  IF existente IS NULL THEN
    SELECT id INTO existente FROM public.clientes
    WHERE barbearia_id = NEW.barbearia_id AND lower(nome) = lower(NEW.cliente)
      AND (v_tel = '' OR whatsapp = '') LIMIT 1;
  END IF;
  IF existente IS NULL THEN
    INSERT INTO public.clientes (barbearia_id, nome, whatsapp, visitas, ultimo_corte, gasto_total)
    VALUES (NEW.barbearia_id, NEW.cliente, v_tel, 1, to_char(now() AT TIME ZONE 'America/Fortaleza', 'DD/MM/YYYY'), NEW.total);
  ELSE
    UPDATE public.clientes SET visitas = visitas + 1, gasto_total = gasto_total + NEW.total,
      whatsapp = CASE WHEN v_tel <> '' THEN v_tel ELSE whatsapp END,
      ultimo_corte = to_char(now() AT TIME ZONE 'America/Fortaleza', 'DD/MM/YYYY')
    WHERE id = existente;
  END IF;
  RETURN NEW;
END; $function$;

DO $do$
DECLARE r record; def text;
BEGIN
  FOR r IN SELECT p.oid FROM pg_proc p JOIN pg_namespace s ON s.oid = p.pronamespace
    WHERE s.nspname = 'public' AND p.prokind = 'f' AND p.proname IN ('agendar_publico','ia_iniciar_turno','ia_meus_agendamentos',
      'ia_criar_agendamento','wa_resposta_lembrete','lgpd_telefone','wa_handoff','_cliente_pode_alterar','criar_agendamento','painel_criar_agendamento')
  LOOP
    def := pg_get_functiondef(r.oid);
    def := regexp_replace(def, $re$regexp_replace\((coalesce\([a-z_.]+, ''\)|[a-z_.]+), '\\D', '', 'g'\)$re$, 'public.telefone_canonico(\1)', 'g');
    def := replace(def, 'IF length(v_tel) < 10 OR length(v_tel) > 13 THEN', 'IF NOT public.telefone_valido(v_tel) THEN');
    def := replace(def, 'IF length(v_tel) < 10 THEN', 'IF NOT public.telefone_valido(v_tel) THEN');
    def := replace(def, 'length(v_tel) >= 10 AND', 'public.telefone_valido(v_tel) AND');
    IF position('regexp_replace' in def) > 0 THEN RAISE EXCEPTION 'Telefone: padrão não convertido em %', r.oid::regprocedure; END IF;
    EXECUTE def;
  END LOOP;
END $do$;