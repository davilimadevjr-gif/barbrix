-- Chave do provedor de IA cadastrada no painel adm. Guardada cifrada (src/lib/chave-ia.server.ts); só o servidor lê.
CREATE TABLE public.provedor_ia (
  provedor text PRIMARY KEY CHECK (provedor = 'openai'),
  chave_cifrada text NOT NULL,
  final text NOT NULL,
  atualizado_em timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.provedor_ia FROM anon, authenticated;
GRANT ALL ON public.provedor_ia TO service_role;
ALTER TABLE public.provedor_ia ENABLE ROW LEVEL SECURITY; -- sem policies
