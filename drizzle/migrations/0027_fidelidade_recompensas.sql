ALTER TABLE public.barbearias ADD COLUMN IF NOT EXISTS fidelidade_meta integer NOT NULL DEFAULT 10 CHECK (fidelidade_meta BETWEEN 1 AND 1000);
ALTER TABLE public.barbearias ADD COLUMN IF NOT EXISTS fidelidade_recompensa text NOT NULL DEFAULT '1 serviço grátis' CHECK (length(fidelidade_recompensa) BETWEEN 2 AND 80);
ALTER TABLE public.barbearias ADD COLUMN IF NOT EXISTS fidelidade_mensagens boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.fidelidade_resgates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  cliente_id uuid REFERENCES public.clientes(id) ON DELETE SET NULL,
  whatsapp text NOT NULL,
  cliente_nome text NOT NULL,
  pontos integer NOT NULL CHECK (pontos > 0),
  recompensa text NOT NULL,
  servico_id uuid REFERENCES public.servicos(id) ON DELETE SET NULL,
  servico_nome text,
  criado_por uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS fidelidade_resgates_cliente_idx ON public.fidelidade_resgates (barbearia_id, whatsapp, created_at DESC);
GRANT SELECT ON public.fidelidade_resgates TO authenticated;
GRANT ALL ON public.fidelidade_resgates TO service_role;
ALTER TABLE public.fidelidade_resgates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Dono vê resgates" ON public.fidelidade_resgates FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.barbearias b WHERE b.id = barbearia_id AND b.owner_id = auth.uid()));

-- Saldo único: pontos ganhos (concluídos desde a 1ª ativação) menos resgatados.
CREATE OR REPLACE FUNCTION public.fidelidade_pontos(_barbearia_id uuid, _whatsapp text)
RETURNS TABLE(ganhos integer, resgatados integer, saldo integer) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  WITH g AS (SELECT count(a.id)::int n FROM public.barbearias b JOIN public.agendamentos a ON a.barbearia_id=b.id
             WHERE b.id=_barbearia_id AND _whatsapp<>'' AND a.cliente_whatsapp=_whatsapp AND a.status='concluido' AND a.inicio>=b.fidelidade_inicio),
       r AS (SELECT coalesce(sum(pontos),0)::int n FROM public.fidelidade_resgates WHERE barbearia_id=_barbearia_id AND whatsapp=_whatsapp)
  SELECT g.n, r.n, greatest(g.n-r.n,0) FROM g, r;
$$;
REVOKE ALL ON FUNCTION public.fidelidade_pontos(uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fidelidade_pontos(uuid,text) TO service_role;

CREATE OR REPLACE FUNCTION public.fidelidade_saldos()
RETURNS TABLE(cliente_id uuid, nome text, whatsapp text, ganhos integer, resgatados integer, saldo integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT c.id, c.nome, c.whatsapp, p.ganhos, p.resgatados, p.saldo
  FROM public.barbearias b JOIN public.clientes c ON c.barbearia_id=b.id
  CROSS JOIN LATERAL public.fidelidade_pontos(b.id, c.whatsapp) p
  WHERE b.owner_id=auth.uid() AND b.fidelidade_ativa
  ORDER BY p.saldo DESC, c.nome;
$$;
REVOKE ALL ON FUNCTION public.fidelidade_saldos() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fidelidade_saldos() TO authenticated, service_role;
COMMENT ON FUNCTION public.painel_fidelidade() IS 'DEPRECATED: substituída por fidelidade_saldos (desconta resgates).';

CREATE OR REPLACE FUNCTION public.configurar_regra_fidelidade(_meta integer, _recompensa text, _mensagens boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Entre na sua conta.'; END IF;
  IF _meta IS NULL OR _meta < 1 OR _meta > 1000 THEN RAISE EXCEPTION 'A meta deve ficar entre 1 e 1000 pontos.'; END IF;
  IF length(trim(coalesce(_recompensa,''))) < 2 OR length(trim(_recompensa)) > 80 THEN RAISE EXCEPTION 'Descreva a recompensa em até 80 caracteres.'; END IF;
  UPDATE public.barbearias SET fidelidade_meta=_meta, fidelidade_recompensa=trim(_recompensa), fidelidade_mensagens=coalesce(_mensagens,false) WHERE owner_id=auth.uid();
  IF NOT FOUND THEN RAISE EXCEPTION 'Estabelecimento não encontrado.'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.configurar_regra_fidelidade(integer,text,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.configurar_regra_fidelidade(integer,text,boolean) TO authenticated, service_role;

-- Troca de pontos: o banco confere o saldo e desconta exatamente a meta.
CREATE OR REPLACE FUNCTION public.resgatar_fidelidade(_cliente_id uuid, _servico_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE b public.barbearias; c public.clientes; s public.servicos; p record; rid uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Entre na sua conta.'; END IF;
  SELECT * INTO c FROM public.clientes WHERE id=_cliente_id;
  SELECT * INTO b FROM public.barbearias WHERE id=c.barbearia_id AND owner_id=auth.uid();
  IF b.id IS NULL THEN RAISE EXCEPTION 'Cliente não encontrado.'; END IF;
  IF NOT b.fidelidade_ativa THEN RAISE EXCEPTION 'Ative o programa de fidelidade primeiro.'; END IF;
  IF public.acesso_barbearia(b.id)='leitura' THEN RAISE EXCEPTION 'Assinatura inativa: modo somente leitura.'; END IF;
  IF _servico_id IS NOT NULL THEN
    SELECT * INTO s FROM public.servicos WHERE id=_servico_id AND barbearia_id=b.id;
    IF s.id IS NULL THEN RAISE EXCEPTION 'Serviço inválido.'; END IF;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('fidelidade:'||b.id||':'||c.whatsapp));
  SELECT * INTO p FROM public.fidelidade_pontos(b.id, c.whatsapp);
  IF p.saldo < b.fidelidade_meta THEN RAISE EXCEPTION 'Saldo insuficiente: % de % pontos.', p.saldo, b.fidelidade_meta; END IF;
  INSERT INTO public.fidelidade_resgates (barbearia_id, cliente_id, whatsapp, cliente_nome, pontos, recompensa, servico_id, servico_nome, criado_por)
  VALUES (b.id, c.id, c.whatsapp, c.nome, b.fidelidade_meta, b.fidelidade_recompensa, s.id, s.nome, auth.uid()) RETURNING id INTO rid;
  RETURN jsonb_build_object('id', rid, 'saldo', p.saldo - b.fidelidade_meta);
END $$;
REVOKE ALL ON FUNCTION public.resgatar_fidelidade(uuid,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resgatar_fidelidade(uuid,uuid) TO authenticated, service_role;

-- Regra pública (sem saldos nem telefones).
CREATE OR REPLACE FUNCTION public.fidelidade_publica(_slug text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT jsonb_build_object('ativa', b.fidelidade_ativa, 'meta', b.fidelidade_meta, 'recompensa', b.fidelidade_recompensa,
    'consulta_whatsapp', EXISTS (SELECT 1 FROM public.whatsapp_config w WHERE w.barbearia_id=b.id AND w.ativo))
  FROM public.barbearias b WHERE b.slug=_slug AND b.fidelidade_ativa;
$$;
REVOKE ALL ON FUNCTION public.fidelidade_publica(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fidelidade_publica(text) TO anon, authenticated, service_role;

-- Saldo pedido pelo próprio número no WhatsApp (posse do número comprovada pela Meta).
CREATE OR REPLACE FUNCTION public.ia_fidelidade_saldo(_barbearia_id uuid, _telefone text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT CASE WHEN NOT b.fidelidade_ativa THEN jsonb_build_object('ativa', false)
    ELSE jsonb_build_object('ativa', true, 'meta', b.fidelidade_meta, 'recompensa', b.fidelidade_recompensa,
      'nome', (SELECT c.nome FROM public.clientes c WHERE c.barbearia_id=b.id AND c.whatsapp=public.telefone_canonico(_telefone) LIMIT 1),
      'saldo', (SELECT saldo FROM public.fidelidade_pontos(b.id, public.telefone_canonico(_telefone)))) END
  FROM public.barbearias b WHERE b.id=_barbearia_id;
$$;
REVOKE ALL ON FUNCTION public.ia_fidelidade_saldo(uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ia_fidelidade_saldo(uuid,text) TO service_role;

-- Quem recebe mensagens de fidelidade agora (opt-out, consentimento e janela 9h–20h).
CREATE OR REPLACE FUNCTION public.fidelidade_candidatos(_limite integer DEFAULT 100)
RETURNS TABLE(barbearia_id uuid, tipo text, cliente_id uuid, agendamento_id uuid, nome text, telefone text, profissional text, barbearia text, saldo integer, faltam integer, meta integer, recompensa text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  WITH b AS (
    SELECT b.*, (now() AT TIME ZONE b.fuso)::date hoje FROM public.barbearias b
    WHERE b.fidelidade_ativa AND b.fidelidade_mensagens AND public.acesso_barbearia(b.id)<>'leitura'
      AND extract(hour FROM now() AT TIME ZONE b.fuso) BETWEEN 9 AND 19
  ),
  c AS (
    SELECT c.*, b.nome bnome, b.hoje, b.fidelidade_meta meta, b.fidelidade_recompensa rec, b.fidelidade_inicio ini, b.id bid,
      (SELECT x.saldo FROM public.fidelidade_pontos(b.id, c.whatsapp) x) sal
    FROM b JOIN public.clientes c ON c.barbearia_id=b.id
    WHERE NOT c.optout AND c.consentimento_em IS NOT NULL AND public.telefone_valido(c.whatsapp)
  ),
  visita AS (
    SELECT c.bid, CASE WHEN c.meta-c.sal BETWEEN 1 AND 2 THEN 'fid_faltam' ELSE 'fid_pontos' END tipo, c.id, a.id ag, c.nome, c.whatsapp,
      coalesce(x.nome,'nossa equipe') prof, c.bnome, c.sal, greatest(c.meta-c.sal,0) falt, c.meta, c.rec
    FROM c JOIN public.agendamentos a ON a.barbearia_id=c.bid AND a.cliente_whatsapp=c.whatsapp AND a.status='concluido' AND a.inicio>=c.ini
      LEFT JOIN public.barbeiros x ON x.id=a.barbeiro_id
    WHERE a.fim <= now() - interval '30 minutes' AND a.fim > now() - interval '24 hours'
      AND NOT EXISTS (SELECT 1 FROM public.automacao_envios e WHERE e.agendamento_id=a.id AND e.tipo IN ('fid_pontos','fid_faltam'))
  ),
  aniv AS (
    SELECT c.bid, 'fid_aniversario', c.id, NULL::uuid, c.nome, c.whatsapp,
      coalesce((SELECT x.nome FROM public.agendamentos a JOIN public.barbeiros x ON x.id=a.barbeiro_id WHERE a.barbearia_id=c.bid AND a.cliente_whatsapp=c.whatsapp AND a.status='concluido' ORDER BY a.inicio DESC LIMIT 1),'nossa equipe'),
      c.bnome, c.sal, greatest(c.meta-c.sal,0), c.meta, c.rec
    FROM c WHERE c.aniversario IS NOT NULL AND to_char(c.aniversario,'MM-DD')=to_char(c.hoje,'MM-DD')
      AND NOT EXISTS (SELECT 1 FROM public.automacoes au WHERE au.barbearia_id=c.bid AND au.tipo='aniversario' AND au.ativo)
      AND NOT EXISTS (SELECT 1 FROM public.automacao_envios e WHERE e.cliente_id=c.id AND e.tipo IN ('aniversario','fid_aniversario') AND e.status<>'falhou' AND e.created_at > now()-interval '300 days')
  )
  SELECT DISTINCT ON (t.id) * FROM (SELECT * FROM visita UNION ALL SELECT * FROM aniv) t ORDER BY t.id, t.tipo LIMIT _limite;
$$;
REVOKE ALL ON FUNCTION public.fidelidade_candidatos(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fidelidade_candidatos(integer) TO service_role;
