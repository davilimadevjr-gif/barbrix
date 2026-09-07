CREATE POLICY "midia_leitura_publica" ON storage.objects FOR SELECT USING (bucket_id = 'midia');
CREATE POLICY "midia_upload" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'midia');
CREATE POLICY "midia_update" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'midia') WITH CHECK (bucket_id = 'midia');
CREATE POLICY "midia_delete" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'midia');