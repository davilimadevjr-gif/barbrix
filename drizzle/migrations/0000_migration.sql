DROP POLICY IF EXISTS "agendamentos_public_create" ON public.agendamentos;
CREATE POLICY "agendamentos_public_create" ON public.agendamentos FOR INSERT TO anon, authenticated
WITH CHECK (
  status = 'pendente' AND lido = false AND total >= 0
  AND char_length(cliente) BETWEEN 1 AND 120
  AND char_length(cliente_whatsapp) <= 30
  AND EXISTS (SELECT 1 FROM public.barbearias b WHERE b.id = barbearia_id)
  AND (barbeiro_id IS NULL OR EXISTS (SELECT 1 FROM public.barbeiros x WHERE x.id = barbeiro_id AND x.barbearia_id = agendamentos.barbearia_id))
  AND (servico_id IS NULL OR EXISTS (SELECT 1 FROM public.servicos x WHERE x.id = servico_id AND x.barbearia_id = agendamentos.barbearia_id))
  AND (produto_id IS NULL OR EXISTS (SELECT 1 FROM public.produtos x WHERE x.id = produto_id AND x.barbearia_id = agendamentos.barbearia_id))
);

DROP POLICY IF EXISTS "bloqueios_public_read" ON public.bloqueios;
CREATE POLICY "bloqueios_public_read" ON public.bloqueios FOR SELECT TO anon, authenticated
USING (data >= to_char((now() AT TIME ZONE 'America/Fortaleza')::date, 'YYYY-MM-DD'));

DROP POLICY IF EXISTS "midia_leitura_publica" ON storage.objects;
DROP POLICY IF EXISTS "midia_upload" ON storage.objects;
DROP POLICY IF EXISTS "midia_update" ON storage.objects;
DROP POLICY IF EXISTS "midia_delete" ON storage.objects;
CREATE POLICY "midia_owner_read" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'midia' AND (storage.foldername(name))[1] = (select auth.uid()::text));
CREATE POLICY "midia_owner_upload" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'midia' AND (storage.foldername(name))[1] = (select auth.uid()::text));
CREATE POLICY "midia_owner_update" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'midia' AND (storage.foldername(name))[1] = (select auth.uid()::text))
  WITH CHECK (bucket_id = 'midia' AND (storage.foldername(name))[1] = (select auth.uid()::text));
CREATE POLICY "midia_owner_delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'midia' AND (storage.foldername(name))[1] = (select auth.uid()::text));