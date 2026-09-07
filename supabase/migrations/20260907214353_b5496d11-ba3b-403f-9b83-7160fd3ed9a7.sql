GRANT SELECT ON public.horarios TO anon;
GRANT SELECT ON public.bloqueios TO anon;

DROP POLICY IF EXISTS horarios_public_read ON public.horarios;
CREATE POLICY horarios_public_read ON public.horarios FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS bloqueios_public_read ON public.bloqueios;
CREATE POLICY bloqueios_public_read ON public.bloqueios FOR SELECT TO anon, authenticated USING (true);