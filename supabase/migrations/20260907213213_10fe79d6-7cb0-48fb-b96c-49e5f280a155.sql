-- Horários de atendimento
CREATE TABLE public.horarios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  dia_semana smallint NOT NULL CHECK (dia_semana BETWEEN 0 AND 6),
  inicio text NOT NULL DEFAULT '09:00',
  fim text NOT NULL DEFAULT '18:00',
  intervalo integer NOT NULL DEFAULT 40,
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.horarios TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.horarios TO authenticated;
GRANT ALL ON public.horarios TO service_role;
ALTER TABLE public.horarios ENABLE ROW LEVEL SECURITY;
CREATE POLICY horarios_public_read ON public.horarios FOR SELECT USING (true);
CREATE POLICY horarios_owner_write ON public.horarios FOR ALL TO authenticated
  USING (public.owns_barbearia(barbearia_id)) WITH CHECK (public.owns_barbearia(barbearia_id));

-- Bloqueios (feriados, folgas, horários pontuais)
CREATE TABLE public.bloqueios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  data text NOT NULL,
  hora text,
  motivo text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.bloqueios TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.bloqueios TO authenticated;
GRANT ALL ON public.bloqueios TO service_role;
ALTER TABLE public.bloqueios ENABLE ROW LEVEL SECURITY;
CREATE POLICY bloqueios_public_read ON public.bloqueios FOR SELECT USING (true);
CREATE POLICY bloqueios_owner_write ON public.bloqueios FOR ALL TO authenticated
  USING (public.owns_barbearia(barbearia_id)) WITH CHECK (public.owns_barbearia(barbearia_id));

-- Aparelhos que recebem aviso push
CREATE TABLE public.push_inscricoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL DEFAULT '',
  auth text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.push_inscricoes TO authenticated;
GRANT ALL ON public.push_inscricoes TO service_role;
ALTER TABLE public.push_inscricoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY push_owner_all ON public.push_inscricoes FOR ALL TO authenticated
  USING (public.owns_barbearia(barbearia_id)) WITH CHECK (public.owns_barbearia(barbearia_id));

-- Agendamentos: lido/não lido + trava de horário único
ALTER TABLE public.agendamentos ADD COLUMN IF NOT EXISTS lido boolean NOT NULL DEFAULT false;

DELETE FROM public.agendamentos a USING public.agendamentos b
  WHERE a.ctid < b.ctid AND a.barbearia_id = b.barbearia_id
    AND a.barbeiro_id IS NOT DISTINCT FROM b.barbeiro_id
    AND a.data_hora = b.data_hora AND a.status <> 'cancelado' AND b.status <> 'cancelado';

CREATE UNIQUE INDEX agendamentos_horario_unico
  ON public.agendamentos (barbearia_id, barbeiro_id, data_hora)
  WHERE status <> 'cancelado';

-- Atualiza updated_at dos horários
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;
REVOKE EXECUTE ON FUNCTION public.update_updated_at_column() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER horarios_updated_at BEFORE UPDATE ON public.horarios
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER PUBLICATION supabase_realtime ADD TABLE public.agendamentos;