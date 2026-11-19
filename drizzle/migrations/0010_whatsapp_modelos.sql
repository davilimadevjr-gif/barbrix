CREATE TABLE public.whatsapp_modelos (
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  nome text NOT NULL,
  versao int NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'NAO_CRIADO',
  motivo text,
  meta_id text,
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (barbearia_id, nome)
);
GRANT SELECT ON public.whatsapp_modelos TO authenticated;
GRANT ALL ON public.whatsapp_modelos TO service_role;
ALTER TABLE public.whatsapp_modelos ENABLE ROW LEVEL SECURITY;
CREATE POLICY whatsapp_modelos_ler ON public.whatsapp_modelos FOR SELECT TO authenticated USING (public.owns_barbearia(barbearia_id));