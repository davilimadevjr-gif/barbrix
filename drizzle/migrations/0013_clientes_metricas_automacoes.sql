ALTER TABLE public.clientes
  ADD COLUMN IF NOT EXISTS aniversario date,
  ADD COLUMN IF NOT EXISTS optout boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS optout_em timestamptz,
  ADD COLUMN IF NOT EXISTS consentimento_em timestamptz,
  ADD COLUMN IF NOT EXISTS consentimento_origem text;
UPDATE public.clientes SET consentimento_em = created_at, consentimento_origem = 'agendamento_anterior' WHERE consentimento_em IS NULL;

CREATE OR REPLACE FUNCTION public.clientes_consentimento_padrao() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.consentimento_em IS NULL THEN NEW.consentimento_em := now(); NEW.consentimento_origem := coalesce(NEW.consentimento_origem, 'agendamento'); END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS clientes_consentimento ON public.clientes;
CREATE TRIGGER clientes_consentimento BEFORE INSERT ON public.clientes FOR EACH ROW EXECUTE FUNCTION public.clientes_consentimento_padrao();

ALTER TABLE public.barbearias
  ADD COLUMN IF NOT EXISTS recencia_ativo_dias integer NOT NULL DEFAULT 30,
  ADD COLUMN IF NOT EXISTS recencia_risco_dias integer NOT NULL DEFAULT 60;

CREATE OR REPLACE FUNCTION public.painel_atualizar_status(_id uuid, _status text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF _status NOT IN ('pendente', 'confirmado', 'concluido', 'cancelado', 'falta') THEN
    RETURN jsonb_build_object('ok', false, 'codigo', 'invalido', 'erro', 'Status inválido.');
  END IF;
  BEGIN
    UPDATE public.agendamentos a SET status = _status WHERE a.id = _id AND public.owns_barbearia(a.barbearia_id);
    IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'codigo', 'sem_acesso', 'erro', 'Sem acesso a este agendamento.'); END IF;
  EXCEPTION WHEN exclusion_violation OR unique_violation THEN
    RETURN jsonb_build_object('ok', false, 'codigo', 'horario_indisponivel', 'erro', 'Este horário já foi ocupado por outro agendamento.');
  END;
  RETURN jsonb_build_object('ok', true, 'id', _id);
END; $$;

CREATE TABLE IF NOT EXISTS public.automacoes (
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  tipo text NOT NULL CHECK (tipo IN ('retorno','aniversario','pos_atendimento','reativacao')),
  ativo boolean NOT NULL DEFAULT false,
  dias integer NOT NULL DEFAULT 30 CHECK (dias BETWEEN 0 AND 365),
  texto text NOT NULL DEFAULT '' CHECK (length(texto) <= 500),
  janela_inicio smallint NOT NULL DEFAULT 9 CHECK (janela_inicio BETWEEN 0 AND 23),
  janela_fim smallint NOT NULL DEFAULT 20 CHECK (janela_fim BETWEEN 1 AND 24),
  intervalo_dias integer NOT NULL DEFAULT 7 CHECK (intervalo_dias BETWEEN 1 AND 365),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (barbearia_id, tipo)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.automacoes TO authenticated;
GRANT ALL ON public.automacoes TO service_role;
ALTER TABLE public.automacoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Dono gerencia automacoes" ON public.automacoes FOR ALL TO authenticated
  USING (public.owns_barbearia(barbearia_id)) WITH CHECK (public.owns_barbearia(barbearia_id));

CREATE TABLE IF NOT EXISTS public.automacao_envios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  cliente_id uuid REFERENCES public.clientes(id) ON DELETE SET NULL,
  agendamento_id uuid REFERENCES public.agendamentos(id) ON DELETE SET NULL,
  tipo text NOT NULL,
  canal text NOT NULL DEFAULT 'whatsapp',
  telefone text NOT NULL,
  texto text NOT NULL,
  status text NOT NULL DEFAULT 'enviando',
  erro text,
  mensagem_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS automacao_envios_cliente_idx ON public.automacao_envios (barbearia_id, cliente_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS automacao_envios_pos_uniq ON public.automacao_envios (agendamento_id, tipo) WHERE agendamento_id IS NOT NULL;
GRANT SELECT ON public.automacao_envios TO authenticated;
GRANT ALL ON public.automacao_envios TO service_role;
ALTER TABLE public.automacao_envios ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Dono le envios" ON public.automacao_envios FOR SELECT TO authenticated USING (public.owns_barbearia(barbearia_id));

-- Métricas por cliente (só concluídos contam como visita)
CREATE OR REPLACE FUNCTION public.clientes_metricas(_barbearia_id uuid)
RETURNS TABLE(cliente_id uuid, visitas integer, ultima_visita timestamptz, dias_sem_vir integer, status_recencia text,
  gasto numeric, ticket_medio numeric, intervalo_medio_dias numeric, barbeiro_preferido text, servico_preferido text,
  proxima_visita timestamptz, faltas integer, cancelamentos integer, barbeiros uuid[], primeira_visita timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH b AS (SELECT * FROM public.barbearias WHERE id = _barbearia_id AND public.owns_barbearia(id)),
  ag AS (
    SELECT c.id cid, a.* FROM public.clientes c JOIN b ON b.id = c.barbearia_id
    JOIN public.agendamentos a ON a.barbearia_id = c.barbearia_id AND a.cliente_whatsapp = c.whatsapp AND c.whatsapp <> ''
  ),
  conc AS (SELECT cid, inicio, total, barbeiro_id, servico_id,
      inicio - lag(inicio) OVER (PARTITION BY cid ORDER BY inicio) dif
    FROM ag WHERE status = 'concluido' AND inicio IS NOT NULL),
  agg AS (SELECT cid, count(*)::int n, max(inicio) ult, min(inicio) pri, sum(total) g,
      avg(extract(epoch FROM dif) / 86400) im, array_agg(DISTINCT barbeiro_id) FILTER (WHERE barbeiro_id IS NOT NULL) bs
    FROM conc GROUP BY cid)
  SELECT c.id, coalesce(agg.n, 0), agg.ult,
    CASE WHEN agg.ult IS NULL THEN NULL ELSE ((now() AT TIME ZONE b.fuso)::date - (agg.ult AT TIME ZONE b.fuso)::date) END,
    CASE WHEN agg.ult IS NULL THEN 'sem_visitas'
      WHEN ((now() AT TIME ZONE b.fuso)::date - (agg.ult AT TIME ZONE b.fuso)::date) <= b.recencia_ativo_dias THEN 'ativo'
      WHEN ((now() AT TIME ZONE b.fuso)::date - (agg.ult AT TIME ZONE b.fuso)::date) <= b.recencia_risco_dias THEN 'em_risco'
      ELSE 'inativo' END,
    coalesce(agg.g, 0), CASE WHEN agg.n > 0 THEN round(agg.g / agg.n, 2) ELSE 0 END, round(agg.im::numeric, 1),
    (SELECT x.nome FROM conc JOIN public.barbeiros x ON x.id = conc.barbeiro_id WHERE conc.cid = c.id GROUP BY x.nome ORDER BY count(*) DESC, x.nome LIMIT 1),
    (SELECT s.nome FROM conc JOIN public.servicos s ON s.id = conc.servico_id WHERE conc.cid = c.id GROUP BY s.nome ORDER BY count(*) DESC, s.nome LIMIT 1),
    (SELECT min(inicio) FROM ag WHERE ag.cid = c.id AND ag.status IN ('pendente','confirmado') AND ag.inicio > now()),
    (SELECT count(*)::int FROM ag WHERE ag.cid = c.id AND ag.status = 'falta'),
    (SELECT count(*)::int FROM ag WHERE ag.cid = c.id AND ag.status = 'cancelado'),
    coalesce(agg.bs, '{}'), agg.pri
  FROM public.clientes c JOIN b ON b.id = c.barbearia_id LEFT JOIN agg ON agg.cid = c.id;
$$;

-- Cards do topo para um período [_inicio, _fim] (datas no fuso da barbearia)
CREATE OR REPLACE FUNCTION public.clientes_resumo(_barbearia_id uuid, _inicio date, _fim date)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH b AS (SELECT * FROM public.barbearias WHERE id = _barbearia_id AND public.owns_barbearia(id)),
  a AS (SELECT x.*, (x.inicio AT TIME ZONE b.fuso)::date dia FROM public.agendamentos x JOIN b ON b.id = x.barbearia_id
        WHERE x.inicio IS NOT NULL AND x.cliente_whatsapp <> ''),
  conc AS (SELECT * FROM a WHERE status = 'concluido'),
  prim AS (SELECT cliente_whatsapp tel, min(dia) d FROM conc GROUP BY 1),
  periodo AS (SELECT DISTINCT cliente_whatsapp tel FROM conc WHERE dia BETWEEN _inicio AND _fim),
  visitas AS (SELECT cliente_whatsapp tel, inicio, lead(inicio) OVER (PARTITION BY cliente_whatsapp ORDER BY inicio) prox FROM conc),
  m AS (SELECT * FROM public.clientes_metricas(_barbearia_id))
  SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM b) THEN NULL ELSE jsonb_build_object(
    'novos', (SELECT count(*) FROM periodo p JOIN prim ON prim.tel = p.tel WHERE prim.d BETWEEN _inicio AND _fim),
    'recorrentes', (SELECT count(*) FROM periodo p JOIN prim ON prim.tel = p.tel WHERE prim.d < _inicio),
    'retorno_30', (SELECT round(100.0 * count(*) FILTER (WHERE prox - inicio <= interval '30 days') / nullif(count(*), 0), 1) FROM visitas WHERE inicio < now() - interval '30 days'),
    'retorno_60', (SELECT round(100.0 * count(*) FILTER (WHERE prox - inicio <= interval '60 days') / nullif(count(*), 0), 1) FROM visitas WHERE inicio < now() - interval '60 days'),
    'retorno_90', (SELECT round(100.0 * count(*) FILTER (WHERE prox - inicio <= interval '90 days') / nullif(count(*), 0), 1) FROM visitas WHERE inicio < now() - interval '90 days'),
    'em_risco', (SELECT count(*) FROM m WHERE status_recencia = 'em_risco'),
    'inativos', (SELECT count(*) FROM m WHERE status_recencia = 'inativo'),
    'valor_medio_cliente', (SELECT round(coalesce(sum(total), 0) / nullif(count(DISTINCT cliente_whatsapp), 0), 2) FROM conc WHERE dia BETWEEN _inicio AND _fim),
    'taxa_falta', (SELECT round(100.0 * count(*) FILTER (WHERE status = 'falta') / nullif(count(*) FILTER (WHERE status IN ('concluido','falta')), 0), 1) FROM a WHERE dia BETWEEN _inicio AND _fim)
  ) END;
$$;

-- Candidatos às automações agora (service_role). Respeita opt-out, consentimento, janela e intervalo.
CREATE OR REPLACE FUNCTION public.automacoes_candidatos(_limite integer DEFAULT 200)
RETURNS TABLE(barbearia_id uuid, tipo text, cliente_id uuid, agendamento_id uuid, nome text, telefone text, dias integer, barbeiro text, texto text, barbearia text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH au AS (
    SELECT au.*, b.fuso, b.nome bnome, extract(hour FROM now() AT TIME ZONE b.fuso)::int hora, (now() AT TIME ZONE b.fuso)::date hoje
    FROM public.automacoes au JOIN public.barbearias b ON b.id = au.barbearia_id
    WHERE au.ativo AND public.acesso_barbearia(b.id) <> 'leitura'
  ),
  au_ok AS (SELECT * FROM au WHERE hora >= janela_inicio AND hora < janela_fim),
  cl AS (
    SELECT c.*, au.tipo, au.dias adias, au.intervalo_dias, au.texto atexto, au.bnome, au.hoje, au.fuso,
      (SELECT max(a.inicio) FROM public.agendamentos a WHERE a.barbearia_id = c.barbearia_id AND a.cliente_whatsapp = c.whatsapp AND a.status = 'concluido') ult,
      (SELECT x.nome FROM public.agendamentos a JOIN public.barbeiros x ON x.id = a.barbeiro_id WHERE a.barbearia_id = c.barbearia_id AND a.cliente_whatsapp = c.whatsapp AND a.status = 'concluido' ORDER BY a.inicio DESC LIMIT 1) ult_barbeiro
    FROM au_ok au JOIN public.clientes c ON c.barbearia_id = au.barbearia_id
    WHERE NOT c.optout AND c.consentimento_em IS NOT NULL AND public.telefone_valido(c.whatsapp)
      AND NOT EXISTS (SELECT 1 FROM public.automacao_envios e WHERE e.barbearia_id = c.barbearia_id AND e.cliente_id = c.id
                      AND e.status <> 'falhou' AND e.created_at > now() - make_interval(days => au.intervalo_dias))
  ),
  cand AS (
    SELECT cl.barbearia_id, cl.tipo, cl.id, NULL::uuid ag, cl.nome, cl.whatsapp, (cl.hoje - (cl.ult AT TIME ZONE cl.fuso)::date) d, cl.ult_barbeiro, cl.atexto, cl.bnome
    FROM cl WHERE cl.tipo IN ('retorno','reativacao') AND cl.ult IS NOT NULL
      AND (cl.hoje - (cl.ult AT TIME ZONE cl.fuso)::date) >= cl.adias
      AND (cl.tipo = 'reativacao' OR (cl.hoje - (cl.ult AT TIME ZONE cl.fuso)::date) < coalesce((SELECT dias FROM public.automacoes r WHERE r.barbearia_id = cl.barbearia_id AND r.tipo = 'reativacao' AND r.ativo), 100000))
      AND NOT EXISTS (SELECT 1 FROM public.agendamentos f WHERE f.barbearia_id = cl.barbearia_id AND f.cliente_whatsapp = cl.whatsapp AND f.status IN ('pendente','confirmado') AND f.inicio > now())
      AND NOT EXISTS (SELECT 1 FROM public.automacao_envios e WHERE e.cliente_id = cl.id AND e.tipo = cl.tipo AND e.status <> 'falhou' AND e.created_at > cl.ult)
    UNION ALL
    SELECT cl.barbearia_id, cl.tipo, cl.id, NULL, cl.nome, cl.whatsapp, NULL, cl.ult_barbeiro, cl.atexto, cl.bnome
    FROM cl WHERE cl.tipo = 'aniversario' AND cl.aniversario IS NOT NULL
      AND to_char(cl.aniversario, 'MM-DD') = to_char(cl.hoje, 'MM-DD')
      AND NOT EXISTS (SELECT 1 FROM public.automacao_envios e WHERE e.cliente_id = cl.id AND e.tipo = 'aniversario' AND e.status <> 'falhou' AND e.created_at > now() - interval '300 days')
    UNION ALL
    SELECT cl.barbearia_id, cl.tipo, cl.id, a.id, cl.nome, cl.whatsapp, NULL, x.nome, cl.atexto, cl.bnome
    FROM cl JOIN public.agendamentos a ON a.barbearia_id = cl.barbearia_id AND a.cliente_whatsapp = cl.whatsapp AND a.status = 'concluido'
      LEFT JOIN public.barbeiros x ON x.id = a.barbeiro_id
    WHERE cl.tipo = 'pos_atendimento' AND a.fim <= now() - make_interval(hours => greatest(cl.adias, 1)) AND a.fim > now() - make_interval(hours => greatest(cl.adias, 1) + 24)
      AND NOT EXISTS (SELECT 1 FROM public.automacao_envios e WHERE e.agendamento_id = a.id AND e.tipo = 'pos_atendimento')
  )
  SELECT DISTINCT ON (cand.id) * FROM cand ORDER BY cand.id, CASE cand.tipo WHEN 'pos_atendimento' THEN 0 WHEN 'aniversario' THEN 1 ELSE 2 END LIMIT _limite;
$$;

CREATE OR REPLACE FUNCTION public.cliente_optout(_barbearia_id uuid, _telefone text, _sair boolean)
RETURNS integer LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  WITH u AS (UPDATE public.clientes SET optout = _sair, optout_em = CASE WHEN _sair THEN now() ELSE NULL END
    WHERE barbearia_id = _barbearia_id AND whatsapp = public.telefone_canonico(_telefone) RETURNING 1)
  SELECT count(*)::int FROM u;
$$;

REVOKE ALL ON FUNCTION public.clientes_metricas(uuid), public.clientes_resumo(uuid, date, date),
  public.automacoes_candidatos(integer), public.cliente_optout(uuid, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.clientes_metricas(uuid), public.clientes_resumo(uuid, date, date) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.automacoes_candidatos(integer), public.cliente_optout(uuid, text, boolean) TO service_role;