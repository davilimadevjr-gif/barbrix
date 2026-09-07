-- profiles
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  nome text NOT NULL DEFAULT '',
  email text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "profiles_own" ON public.profiles FOR ALL TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, nome, email)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'nome', NEW.raw_user_meta_data->>'full_name', ''), NEW.email)
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END; $$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- roles
CREATE TYPE public.app_role AS ENUM ('admin', 'dono');
CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "user_roles_own_read" ON public.user_roles FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role);
$$;

-- barbearias
CREATE TABLE public.barbearias (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  nome text NOT NULL,
  slug text NOT NULL UNIQUE,
  logo text NOT NULL DEFAULT '',
  banner text NOT NULL DEFAULT '',
  cor_destaque text NOT NULL DEFAULT 'oklch(0.74 0.17 55)',
  endereco text NOT NULL DEFAULT '',
  whatsapp text NOT NULL DEFAULT '',
  plano text NOT NULL DEFAULT 'trial',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.barbearias TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.barbearias TO authenticated;
GRANT ALL ON public.barbearias TO service_role;
ALTER TABLE public.barbearias ENABLE ROW LEVEL SECURITY;
CREATE POLICY "barbearias_public_read" ON public.barbearias FOR SELECT USING (true);
CREATE POLICY "barbearias_owner_insert" ON public.barbearias FOR INSERT TO authenticated WITH CHECK (auth.uid() = owner_id);
CREATE POLICY "barbearias_owner_update" ON public.barbearias FOR UPDATE TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
CREATE POLICY "barbearias_owner_delete" ON public.barbearias FOR DELETE TO authenticated USING (auth.uid() = owner_id);

CREATE OR REPLACE FUNCTION public.owns_barbearia(_barbearia_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.barbearias b WHERE b.id = _barbearia_id AND b.owner_id = auth.uid());
$$;

-- barbeiros
CREATE TABLE public.barbeiros (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  nome text NOT NULL,
  foto text NOT NULL DEFAULT '',
  especialidades text[] NOT NULL DEFAULT '{}',
  avaliacao numeric NOT NULL DEFAULT 5,
  horarios text NOT NULL DEFAULT '',
  portfolio text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.barbeiros TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.barbeiros TO authenticated;
GRANT ALL ON public.barbeiros TO service_role;
ALTER TABLE public.barbeiros ENABLE ROW LEVEL SECURITY;
CREATE POLICY "barbeiros_public_read" ON public.barbeiros FOR SELECT USING (true);
CREATE POLICY "barbeiros_owner_write" ON public.barbeiros FOR ALL TO authenticated
  USING (public.owns_barbearia(barbearia_id)) WITH CHECK (public.owns_barbearia(barbearia_id));

-- servicos
CREATE TABLE public.servicos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  nome text NOT NULL,
  categoria text NOT NULL DEFAULT '',
  duracao integer NOT NULL DEFAULT 30,
  preco numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.servicos TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.servicos TO authenticated;
GRANT ALL ON public.servicos TO service_role;
ALTER TABLE public.servicos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "servicos_public_read" ON public.servicos FOR SELECT USING (true);
CREATE POLICY "servicos_owner_write" ON public.servicos FOR ALL TO authenticated
  USING (public.owns_barbearia(barbearia_id)) WITH CHECK (public.owns_barbearia(barbearia_id));

-- produtos
CREATE TABLE public.produtos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  nome text NOT NULL,
  foto text NOT NULL DEFAULT '',
  descricao text NOT NULL DEFAULT '',
  preco numeric NOT NULL DEFAULT 0,
  estoque integer NOT NULL DEFAULT 0,
  comissao_barbeiro numeric NOT NULL DEFAULT 0,
  servicos_relacionados text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.produtos TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.produtos TO authenticated;
GRANT ALL ON public.produtos TO service_role;
ALTER TABLE public.produtos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "produtos_public_read" ON public.produtos FOR SELECT USING (true);
CREATE POLICY "produtos_owner_write" ON public.produtos FOR ALL TO authenticated
  USING (public.owns_barbearia(barbearia_id)) WITH CHECK (public.owns_barbearia(barbearia_id));

-- clientes
CREATE TABLE public.clientes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  nome text NOT NULL,
  whatsapp text NOT NULL DEFAULT '',
  visitas integer NOT NULL DEFAULT 0,
  ultimo_corte text NOT NULL DEFAULT '',
  gasto_total numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.clientes TO authenticated;
GRANT ALL ON public.clientes TO service_role;
ALTER TABLE public.clientes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "clientes_owner_all" ON public.clientes FOR ALL TO authenticated
  USING (public.owns_barbearia(barbearia_id)) WITH CHECK (public.owns_barbearia(barbearia_id));

-- agendamentos
CREATE TABLE public.agendamentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  cliente text NOT NULL,
  cliente_whatsapp text NOT NULL DEFAULT '',
  barbeiro_id uuid REFERENCES public.barbeiros(id) ON DELETE SET NULL,
  servico_id uuid REFERENCES public.servicos(id) ON DELETE SET NULL,
  produto_id uuid REFERENCES public.produtos(id) ON DELETE SET NULL,
  data_hora text NOT NULL,
  status text NOT NULL DEFAULT 'pendente',
  total numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT INSERT ON public.agendamentos TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.agendamentos TO authenticated;
GRANT ALL ON public.agendamentos TO service_role;
ALTER TABLE public.agendamentos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "agendamentos_public_create" ON public.agendamentos FOR INSERT WITH CHECK (true);
CREATE POLICY "agendamentos_owner_read" ON public.agendamentos FOR SELECT TO authenticated USING (public.owns_barbearia(barbearia_id));
CREATE POLICY "agendamentos_owner_update" ON public.agendamentos FOR UPDATE TO authenticated USING (public.owns_barbearia(barbearia_id)) WITH CHECK (public.owns_barbearia(barbearia_id));
CREATE POLICY "agendamentos_owner_delete" ON public.agendamentos FOR DELETE TO authenticated USING (public.owns_barbearia(barbearia_id));

CREATE INDEX idx_agendamentos_barbearia ON public.agendamentos(barbearia_id);
CREATE INDEX idx_barbeiros_barbearia ON public.barbeiros(barbearia_id);
CREATE INDEX idx_servicos_barbearia ON public.servicos(barbearia_id);
CREATE INDEX idx_produtos_barbearia ON public.produtos(barbearia_id);
CREATE INDEX idx_clientes_barbearia ON public.clientes(barbearia_id);

-- mantem a ficha do cliente atualizada a cada agendamento
CREATE OR REPLACE FUNCTION public.sync_cliente()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE existente uuid;
BEGIN
  SELECT id INTO existente FROM public.clientes
  WHERE barbearia_id = NEW.barbearia_id AND lower(nome) = lower(NEW.cliente) LIMIT 1;

  IF existente IS NULL THEN
    INSERT INTO public.clientes (barbearia_id, nome, whatsapp, visitas, ultimo_corte, gasto_total)
    VALUES (NEW.barbearia_id, NEW.cliente, NEW.cliente_whatsapp, 1,
            to_char(now() AT TIME ZONE 'America/Fortaleza', 'DD/MM/YYYY'), NEW.total);
  ELSE
    UPDATE public.clientes SET
      visitas = visitas + 1,
      gasto_total = gasto_total + NEW.total,
      whatsapp = CASE WHEN NEW.cliente_whatsapp <> '' THEN NEW.cliente_whatsapp ELSE whatsapp END,
      ultimo_corte = to_char(now() AT TIME ZONE 'America/Fortaleza', 'DD/MM/YYYY')
    WHERE id = existente;
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER on_agendamento_created AFTER INSERT ON public.agendamentos
FOR EACH ROW EXECUTE FUNCTION public.sync_cliente();

-- exemplos
INSERT INTO public.barbearias (id, nome, slug, logo, banner, cor_destaque, endereco, whatsapp, plano) VALUES
('11111111-1111-1111-1111-111111111111', 'Navalha & Co.', 'navalha-co', 'NC', 'https://images.unsplash.com/photo-1585747860715-2ba37e788b70?w=1600&q=80', 'oklch(0.74 0.17 55)', 'Rua das Palmeiras, 220 — Fortaleza/CE', '(85) 99999-1010', 'mensal'),
('22222222-2222-2222-2222-222222222222', 'Studio Barba Real', 'barba-real', 'BR', 'https://images.unsplash.com/photo-1622286342621-4bd786c2447c?w=1600&q=80', 'oklch(0.66 0.15 250)', 'Av. Beira Mar, 1500 — Fortaleza/CE', '(85) 98888-2020', 'pro');

INSERT INTO public.barbeiros (id, barbearia_id, nome, foto, especialidades, avaliacao, horarios, portfolio) VALUES
('aaaaaaa1-0000-4000-8000-000000000001', '11111111-1111-1111-1111-111111111111', 'Rafa Mendes', 'https://images.unsplash.com/photo-1503951914875-452162b0f3f1?w=400&q=80', ARRAY['Degradê','Navalhado'], 4.9, 'Seg a Sáb · 09h–19h', ARRAY['https://images.unsplash.com/photo-1519345182560-3f2917c472ef?w=400&q=80','https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=400&q=80']),
('aaaaaaa1-0000-4000-8000-000000000002', '11111111-1111-1111-1111-111111111111', 'Léo Costa', 'https://images.unsplash.com/photo-1519345182560-3f2917c472ef?w=400&q=80', ARRAY['Barba','Toalha quente'], 4.8, 'Ter a Sáb · 10h–20h', ARRAY['https://images.unsplash.com/photo-1521119989659-a83eee488004?w=400&q=80']),
('aaaaaaa1-0000-4000-8000-000000000003', '11111111-1111-1111-1111-111111111111', 'Duda Alves', 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=400&q=80', ARRAY['Corte social','Infantil'], 5.0, 'Seg a Sex · 08h–17h', ARRAY['https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=400&q=80']),
('aaaaaaa2-0000-4000-8000-000000000001', '22222222-2222-2222-2222-222222222222', 'Caio Real', 'https://images.unsplash.com/photo-1521119989659-a83eee488004?w=400&q=80', ARRAY['Barboterapia'], 4.7, 'Seg a Sáb · 09h–18h', ARRAY['https://images.unsplash.com/photo-1503951914875-452162b0f3f1?w=400&q=80']);

INSERT INTO public.servicos (id, barbearia_id, nome, categoria, duracao, preco) VALUES
('bbbbbbb1-0000-4000-8000-000000000001', '11111111-1111-1111-1111-111111111111', 'Corte masculino', 'Cabelo', 40, 55),
('bbbbbbb1-0000-4000-8000-000000000002', '11111111-1111-1111-1111-111111111111', 'Barba completa', 'Barba', 30, 40),
('bbbbbbb1-0000-4000-8000-000000000003', '11111111-1111-1111-1111-111111111111', 'Corte + Barba', 'Combo', 65, 85),
('bbbbbbb1-0000-4000-8000-000000000004', '11111111-1111-1111-1111-111111111111', 'Platinado', 'Química', 120, 190),
('bbbbbbb2-0000-4000-8000-000000000001', '22222222-2222-2222-2222-222222222222', 'Corte premium', 'Cabelo', 50, 75);

INSERT INTO public.produtos (id, barbearia_id, nome, foto, descricao, preco, estoque, comissao_barbeiro, servicos_relacionados) VALUES
('ccccccc1-0000-4000-8000-000000000001', '11111111-1111-1111-1111-111111111111', 'Pomada Modeladora Matte', 'https://images.unsplash.com/photo-1585232004423-244e0e6904e3?w=600&q=80', 'Fixação forte, efeito seco. A que o Rafa usa no degradê.', 49, 24, 10, ARRAY['bbbbbbb1-0000-4000-8000-000000000001','bbbbbbb1-0000-4000-8000-000000000003']),
('ccccccc1-0000-4000-8000-000000000002', '11111111-1111-1111-1111-111111111111', 'Óleo para Barba 30ml', 'https://images.unsplash.com/photo-1621607512214-68297480165e?w=600&q=80', 'Hidrata e alinha os fios. Cheiro amadeirado.', 39, 12, 12, ARRAY['bbbbbbb1-0000-4000-8000-000000000002','bbbbbbb1-0000-4000-8000-000000000003']),
('ccccccc1-0000-4000-8000-000000000003', '11111111-1111-1111-1111-111111111111', 'Shampoo Anticaspa Pro', 'https://images.unsplash.com/photo-1600857544200-b2f666a9a2ec?w=600&q=80', 'Limpeza profunda sem ressecar o couro cabeludo.', 45, 8, 8, ARRAY['bbbbbbb1-0000-4000-8000-000000000001','bbbbbbb1-0000-4000-8000-000000000004']),
('ccccccc1-0000-4000-8000-000000000004', '11111111-1111-1111-1111-111111111111', 'Kit Máquina + Pente', 'https://images.unsplash.com/photo-1596728325488-58c87691e9af?w=600&q=80', 'Para manter o corte entre as visitas.', 219, 3, 6, ARRAY['bbbbbbb1-0000-4000-8000-000000000001']);
