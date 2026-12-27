-- Painel adm: criar, editar e excluir estabelecimentos, papéis dos usuários e acesso livre.
-- Contas de login (criar, senha, bloquear) passam pelo GoTrue em src/lib/admin.functions.ts.
CREATE TABLE public.admin_registro (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  adm_id uuid, acao text NOT NULL, alvo text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.admin_registro, public.admin_ajustes FROM anon, authenticated; -- o Supabase libera por padrão
GRANT ALL ON public.admin_registro TO service_role;
ALTER TABLE public.admin_registro ENABLE ROW LEVEL SECURITY; -- sem policies: histórico só do servidor

CREATE FUNCTION public._exigir_admin(_acao text, _alvo text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Sem acesso.' USING ERRCODE = '42501'; END IF;
  IF _acao IS NOT NULL THEN INSERT INTO public.admin_registro (adm_id, acao, alvo) VALUES (auth.uid(), _acao, coalesce(_alvo, '')); END IF;
END; $$;

CREATE FUNCTION public.admin_usuarios() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public._exigir_admin(NULL, NULL);
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object(
    'id', u.id, 'email', u.email, 'nome', coalesce(p.nome, ''), 'criado_em', u.created_at, 'ultimo_acesso', u.last_sign_in_at,
    'confirmado', u.email_confirmed_at IS NOT NULL, 'bloqueado', coalesce(u.banned_until > now(), false),
    'google', coalesce(u.raw_app_meta_data->'providers' ? 'google', false),
    'adm', public.has_role(u.id, 'admin'),
    'estabelecimentos', coalesce((SELECT jsonb_agg(b.nome ORDER BY b.created_at) FROM public.barbearias b WHERE b.owner_id = u.id), '[]'::jsonb)
  ) ORDER BY u.created_at DESC) FROM auth.users u LEFT JOIN public.profiles p ON p.id = u.id), '[]'::jsonb);
END; $$;

CREATE FUNCTION public.admin_papel(_user_id uuid, _adm boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public._exigir_admin(CASE WHEN _adm THEN 'tornar_adm' ELSE 'remover_adm' END, _user_id::text);
  IF _adm THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (_user_id, 'admin') ON CONFLICT DO NOTHING;
  ELSIF _user_id = auth.uid() THEN
    RAISE EXCEPTION 'Você não pode tirar o seu próprio acesso de adm.' USING ERRCODE = 'P0001';
  ELSE
    DELETE FROM public.user_roles WHERE user_id = _user_id AND role = 'admin';
  END IF;
END; $$;

-- _id NULL cria (com dono e grade padrão de seg. a sáb.); senão edita. O dono não muda na edição.
CREATE FUNCTION public.admin_salvar_barbearia(_id uuid, _owner_id uuid, _nome text, _slug text, _whatsapp text, _endereco text, _segmento text, _segmento_outro text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid := _id; v_nome text := trim(_nome);
BEGIN
  PERFORM public._exigir_admin(CASE WHEN _id IS NULL THEN 'criar_cliente' ELSE 'editar_cliente' END, coalesce(_id::text, _slug));
  IF coalesce(char_length(v_nome), 0) NOT BETWEEN 2 AND 120 THEN RAISE EXCEPTION 'Informe o nome do estabelecimento.' USING ERRCODE = 'P0001'; END IF;
  IF _slug IS NULL OR _slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' OR char_length(_slug) > 60 THEN RAISE EXCEPTION 'O link só pode ter letras minúsculas, números e hífen.' USING ERRCODE = 'P0001'; END IF;
  IF EXISTS (SELECT 1 FROM public.barbearias WHERE slug = _slug AND id IS DISTINCT FROM _id) THEN RAISE EXCEPTION 'Esse link já está em uso.' USING ERRCODE = 'P0001'; END IF;
  PERFORM set_config('barbrix.sistema', '1', true); -- vale mesmo com o cliente bloqueado
  IF _id IS NULL THEN
    IF _owner_id IS NULL THEN RAISE EXCEPTION 'Informe o dono.' USING ERRCODE = 'P0001'; END IF;
    -- o painel do dono abre um estabelecimento só
    IF EXISTS (SELECT 1 FROM public.barbearias WHERE owner_id = _owner_id) THEN RAISE EXCEPTION 'Este dono já tem um estabelecimento.' USING ERRCODE = 'P0001'; END IF;
    INSERT INTO public.barbearias (owner_id, nome, slug, logo, whatsapp, endereco, segmento, segmento_outro)
    VALUES (_owner_id, v_nome, _slug, upper(left(v_nome, 2)), trim(coalesce(_whatsapp, '')), trim(coalesce(_endereco, '')), _segmento, nullif(trim(_segmento_outro), ''))
    RETURNING id INTO v_id;
    INSERT INTO public.horarios (barbearia_id, dia_semana, inicio, fim, intervalo, ativo)
    SELECT v_id, d, '09:00', '19:00', 30, true FROM generate_series(1, 6) d;
  ELSE
    UPDATE public.barbearias SET nome = v_nome, slug = _slug, whatsapp = trim(coalesce(_whatsapp, '')), endereco = trim(coalesce(_endereco, '')),
      segmento = _segmento, segmento_outro = nullif(trim(_segmento_outro), '') WHERE id = _id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Estabelecimento não encontrado.' USING ERRCODE = 'P0001'; END IF;
  END IF;
  PERFORM set_config('barbrix.sistema', '', true);
  RETURN v_id;
END; $$;

-- Apaga o estabelecimento e tudo dele. O link digitado confirma qual é.
CREATE FUNCTION public.admin_excluir_barbearia(_id uuid, _slug text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public._exigir_admin('excluir_cliente', _slug || ' ' || _id);
  IF NOT EXISTS (SELECT 1 FROM public.barbearias WHERE id = _id AND slug = _slug) THEN RAISE EXCEPTION 'O link digitado não confere.' USING ERRCODE = 'P0001'; END IF;
  IF EXISTS (SELECT 1 FROM public.assinaturas WHERE barbearia_id = _id AND stripe_subscription_id IS NOT NULL AND status NOT IN ('canceled', 'incomplete_expired')) THEN
    RAISE EXCEPTION 'Cancele a assinatura no Stripe antes de excluir, senão a cobrança continua.' USING ERRCODE = 'P0001';
  END IF;
  PERFORM set_config('barbrix.sistema', '1', true);
  DELETE FROM public.agendamentos WHERE barbearia_id = _id;
  DELETE FROM public.barbearias WHERE id = _id;
  PERFORM set_config('barbrix.sistema', '', true);
END; $$;

CREATE FUNCTION public.admin_acesso_livre(_ligado boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public._exigir_admin('acesso_livre', _ligado::text);
  UPDATE public.configuracao_sistema SET acesso_livre = _ligado, updated_at = now() WHERE id;
END; $$;

REVOKE ALL ON FUNCTION public._exigir_admin(text, text), public.admin_usuarios(), public.admin_papel(uuid, boolean),
  public.admin_salvar_barbearia(uuid, uuid, text, text, text, text, text, text), public.admin_excluir_barbearia(uuid, text), public.admin_acesso_livre(boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_usuarios(), public.admin_papel(uuid, boolean),
  public.admin_salvar_barbearia(uuid, uuid, text, text, text, text, text, text), public.admin_excluir_barbearia(uuid, text), public.admin_acesso_livre(boolean) TO authenticated;
