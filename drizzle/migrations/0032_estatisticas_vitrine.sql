create or replace function public.estatisticas_vitrine(_slug text)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'nome', b.nome,
    'agendamentos', (select count(*) from agendamentos a where a.barbearia_id = b.id and a.status <> 'cancelado'),
    'clientes', (select count(*) from clientes c where c.barbearia_id = b.id),
    'profissionais', (select count(*) from barbeiros x where x.barbearia_id = b.id and x.ativo)
  ) from barbearias b where b.slug = _slug
$$;
revoke all on function public.estatisticas_vitrine(text) from public;
grant execute on function public.estatisticas_vitrine(text) to anon, authenticated, service_role;