ALTER TABLE public.barbearias DROP CONSTRAINT IF EXISTS barbearias_segmento_valido;
ALTER TABLE public.barbearias ADD CONSTRAINT barbearias_segmento_valido CHECK (segmento ~ '^[a-z0-9_]{2,40}$');
ALTER TABLE public.barbearias ADD COLUMN IF NOT EXISTS segmento_outro text;
ALTER TABLE public.barbearias ADD CONSTRAINT barbearias_segmento_outro_tam CHECK (segmento_outro IS NULL OR char_length(segmento_outro) <= 60);