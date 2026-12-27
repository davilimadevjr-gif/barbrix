-- WhatsApp por QR Code (Baileys). Os campos da API da Meta ficam só como histórico.
ALTER TABLE public.whatsapp_config
  ALTER COLUMN phone_number_id DROP NOT NULL,
  ALTER COLUMN waba_id DROP NOT NULL,
  ALTER COLUMN token_cifrado DROP NOT NULL,
  ALTER COLUMN metodo SET DEFAULT 'qrcode',
  DROP CONSTRAINT IF EXISTS whatsapp_config_metodo_check,
  ADD CONSTRAINT whatsapp_config_metodo_check CHECK (metodo IN ('manual', 'embedded_signup', 'qrcode'));
