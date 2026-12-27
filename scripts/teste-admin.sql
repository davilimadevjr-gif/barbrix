-- Teste do painel adm. Uso: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/teste-admin.sql (desfaz tudo no fim)
BEGIN;
INSERT INTO auth.users (id, email) VALUES ('00000000-0000-4000-8000-00000000000a', 'adm@teste.local'), ('00000000-0000-4000-8000-00000000000b', 'dono@teste.local');
INSERT INTO public.user_roles (user_id, role) VALUES ('00000000-0000-4000-8000-00000000000a', 'admin');
INSERT INTO public.barbearias (id, nome, slug, owner_id) VALUES ('00000000-0000-4000-8000-0000000000c1', 'Teste Adm', 'teste-adm', '00000000-0000-4000-8000-00000000000b');
INSERT INTO public.whatsapp_config (barbearia_id, numero_exibicao, verificado_em) VALUES ('00000000-0000-4000-8000-0000000000c1', '+5585999999999', now());
INSERT INTO public.ia_chamadas (barbearia_id, tipo, nome, ok, tokens_entrada, tokens_saida, created_at) VALUES
  ('00000000-0000-4000-8000-0000000000c1', 'modelo', 'm', true, 1000, 200, now()),
  ('00000000-0000-4000-8000-0000000000c1', 'modelo', 'm', false, 0, 0, now()),
  ('00000000-0000-4000-8000-0000000000c1', 'ferramenta', 'x', true, 9, 9, now()),
  ('00000000-0000-4000-8000-0000000000c1', 'modelo', 'm', true, 7, 7, now() - interval '40 days');
SET LOCAL ROLE authenticated;

-- dono comum não entra
SET LOCAL request.jwt.claim.sub = '00000000-0000-4000-8000-00000000000b';
DO $$ DECLARE n int := 0; BEGIN
  BEGIN PERFORM public.admin_painel(current_date); EXCEPTION WHEN insufficient_privilege THEN n := n + 1; END;
  BEGIN PERFORM public.admin_ajustar('00000000-0000-4000-8000-0000000000c1', 'liberado', 9999); EXCEPTION WHEN insufficient_privilege THEN n := n + 1; END;
  BEGIN PERFORM public.admin_preco_ia(1, 1); EXCEPTION WHEN insufficient_privilege THEN n := n + 1; END;
  BEGIN PERFORM 1 FROM public.admin_ajustes; EXCEPTION WHEN insufficient_privilege THEN n := n + 1; END;
  ASSERT n = 4, 'dono comum acessou o adm';
END $$;

SET LOCAL request.jwt.claim.sub = '00000000-0000-4000-8000-00000000000a';
DO $$ DECLARE c jsonb; v uuid := '00000000-0000-4000-8000-0000000000c1';
BEGIN
  SELECT x INTO c FROM jsonb_array_elements(public.admin_painel((now() AT TIME ZONE 'America/Sao_Paulo')::date)->'clientes') x WHERE x->>'id' = v::text;
  ASSERT (c->>'tokens_entrada')::int = 1000 AND (c->>'tokens_saida')::int = 200 AND (c->>'chamadas')::int = 2 AND (c->>'falhas')::int = 1, 'soma de tokens: ' || c;
  ASSERT c->>'email' = 'dono@teste.local' AND c->>'whatsapp' = 'conectado', 'dados do cliente';
  PERFORM public.admin_ajustar(v, 'bloqueado', 5);
  ASSERT public.acesso_barbearia(v) = 'leitura' AND (public.limites_barbearia(v)).ia_conversas_mes = 5, 'bloqueio não valeu';
  PERFORM public.admin_ajustar(v, NULL, NULL);
  ASSERT public.acesso_barbearia(v) = 'liberado' AND (public.limites_barbearia(v)).ia_conversas_mes > 5, 'volta ao plano';
END $$;
ROLLBACK;
\echo Todos os critérios passaram.
