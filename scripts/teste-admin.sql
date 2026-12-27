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
  BEGIN PERFORM public.admin_usuarios(); EXCEPTION WHEN insufficient_privilege THEN n := n + 1; END;
  BEGIN PERFORM public.admin_papel(auth.uid(), true); EXCEPTION WHEN insufficient_privilege THEN n := n + 1; END;
  BEGIN PERFORM public.admin_salvar_barbearia(NULL, auth.uid(), 'Xis', 'xis', '', '', 'barbearia', NULL); EXCEPTION WHEN insufficient_privilege THEN n := n + 1; END;
  BEGIN PERFORM public.admin_excluir_barbearia('00000000-0000-4000-8000-0000000000c1', 'teste-adm'); EXCEPTION WHEN insufficient_privilege THEN n := n + 1; END;
  BEGIN PERFORM public.admin_acesso_livre(false); EXCEPTION WHEN insufficient_privilege THEN n := n + 1; END;
  BEGIN PERFORM 1 FROM public.admin_registro; EXCEPTION WHEN insufficient_privilege THEN n := n + 1; END;
  ASSERT n = 10, 'dono comum acessou o adm';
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
DO $$ DECLARE v uuid := '00000000-0000-4000-8000-0000000000c1'; adm uuid := auth.uid(); novo uuid; n int := 0;
BEGIN
  novo := public.admin_salvar_barbearia(NULL, adm, ' Salão Novo ', 'salao-novo', '85999990000', '', 'salao', NULL);
  ASSERT (SELECT nome FROM public.barbearias WHERE id = novo) = 'Salão Novo' AND (SELECT count(*) FROM public.horarios WHERE barbearia_id = novo) = 6, 'criação';
  BEGIN PERFORM public.admin_salvar_barbearia(NULL, adm, 'Outro', 'outro', '', '', 'salao', NULL); EXCEPTION WHEN raise_exception THEN n := n + 1; END;
  BEGIN PERFORM public.admin_salvar_barbearia(v, NULL, 'Teste', 'salao-novo', '', '', 'salao', NULL); EXCEPTION WHEN raise_exception THEN n := n + 1; END;
  BEGIN PERFORM public.admin_salvar_barbearia(v, NULL, 'Teste', 'Com Espaço', '', '', 'salao', NULL); EXCEPTION WHEN raise_exception THEN n := n + 1; END;
  BEGIN PERFORM public.admin_excluir_barbearia(v, 'errado'); EXCEPTION WHEN raise_exception THEN n := n + 1; END;
  BEGIN PERFORM public.admin_papel(adm, false); EXCEPTION WHEN raise_exception THEN n := n + 1; END;
  ASSERT n = 5, 'validações: ' || n;
  -- bloqueado: o adm ainda edita e exclui, com serviço, profissional e agendamento dentro
  PERFORM public.admin_ajustar(v, 'bloqueado', NULL);
  PERFORM public.admin_salvar_barbearia(v, NULL, 'Renomeado', 'teste-adm', '', '', 'barbearia', NULL);
  ASSERT (SELECT nome FROM public.barbearias WHERE id = v) = 'Renomeado', 'edição';
  PERFORM public.admin_papel('00000000-0000-4000-8000-00000000000b', true);
  ASSERT (SELECT (x->>'adm')::boolean FROM jsonb_array_elements(public.admin_usuarios()) x WHERE x->>'id' = '00000000-0000-4000-8000-00000000000b'), 'papel';
  PERFORM public.admin_acesso_livre(false);
END $$;
RESET ROLE;
INSERT INTO public.servicos (id, barbearia_id, nome, duracao, preco) VALUES ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000c1', 'Corte', 30, 40);
INSERT INTO public.barbeiros (id, barbearia_id, nome) VALUES ('00000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-8000-0000000000c1', 'Zé');
INSERT INTO public.agendamentos (barbearia_id, cliente, cliente_whatsapp, barbeiro_id, servico_id, data_hora, inicio, fim, status, total) VALUES
  ('00000000-0000-4000-8000-0000000000c1', 'Ana', '85999990011', '00000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-8000-0000000000d1', '2026-01-05T10:00', '2026-01-05 13:00+00', '2026-01-05 13:30+00', 'concluido', 40);
UPDATE public.assinaturas SET stripe_subscription_id = 'sub_x', status = 'active' WHERE barbearia_id = '00000000-0000-4000-8000-0000000000c1';
SET LOCAL ROLE authenticated;
DO $$ DECLARE ok boolean := false; BEGIN
  BEGIN PERFORM public.admin_excluir_barbearia('00000000-0000-4000-8000-0000000000c1', 'teste-adm'); EXCEPTION WHEN raise_exception THEN ok := true; END;
  ASSERT ok, 'excluiu com cobrança ativa';
END $$;
RESET ROLE; UPDATE public.assinaturas SET status = 'canceled' WHERE barbearia_id = '00000000-0000-4000-8000-0000000000c1'; SET LOCAL ROLE authenticated;
SELECT public.admin_excluir_barbearia('00000000-0000-4000-8000-0000000000c1', 'teste-adm');
RESET ROLE;
DO $$ BEGIN
  ASSERT NOT EXISTS (SELECT 1 FROM public.barbearias WHERE slug = 'teste-adm') AND NOT EXISTS (SELECT 1 FROM public.agendamentos WHERE barbearia_id = '00000000-0000-4000-8000-0000000000c1'), 'exclusão';
  ASSERT (SELECT count(*) FROM public.admin_registro WHERE adm_id = '00000000-0000-4000-8000-00000000000a') >= 5, 'registro';
END $$;
-- chave da OpenAI: nem adm nem visitante leem a tabela direto
DO $$ BEGIN
  ASSERT NOT has_table_privilege('authenticated', 'public.provedor_ia', 'SELECT,INSERT,UPDATE,DELETE') AND NOT has_table_privilege('anon', 'public.provedor_ia', 'SELECT,INSERT,UPDATE,DELETE'), 'provedor_ia exposta';
  ASSERT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.provedor_ia'::regclass), 'provedor_ia sem RLS';
END $$;
ROLLBACK;
\echo Todos os critérios passaram.
