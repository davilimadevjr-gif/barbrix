CREATE TABLE public.clube_planos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  tipo text NOT NULL CHECK (tipo IN ('assinatura','pacote')),
  nome text NOT NULL CHECK (length(nome) BETWEEN 2 AND 80),
  descricao text NOT NULL DEFAULT '' CHECK (length(descricao) <= 500),
  preco numeric NOT NULL CHECK (preco >= 0),
  duracao_dias integer NOT NULL DEFAULT 30 CHECK (duracao_dias BETWEEN 1 AND 730),
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.clube_plano_servicos (
  plano_id uuid NOT NULL REFERENCES public.clube_planos(id) ON DELETE CASCADE,
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  servico_id uuid NOT NULL REFERENCES public.servicos(id) ON DELETE CASCADE,
  quantidade integer CHECK (quantidade IS NULL OR quantidade BETWEEN 1 AND 100),
  PRIMARY KEY (plano_id, servico_id)
);
CREATE SEQUENCE public.clube_vendas_numero START 1000;
CREATE TABLE public.clube_vendas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  plano_id uuid REFERENCES public.clube_planos(id) ON DELETE SET NULL,
  numero bigint NOT NULL DEFAULT nextval('public.clube_vendas_numero'),
  tipo text NOT NULL DEFAULT 'assinatura',
  plano_nome text NOT NULL DEFAULT '',
  cliente_id uuid REFERENCES public.clientes(id) ON DELETE SET NULL,
  cliente_nome text NOT NULL CHECK (length(cliente_nome) BETWEEN 1 AND 120),
  preco numeric NOT NULL DEFAULT 0,
  forma_pagamento text,
  inicio date NOT NULL DEFAULT current_date,
  validade date,
  status text NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo','cancelado')),
  itens jsonb NOT NULL DEFAULT '[]',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.clube_usos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  venda_id uuid NOT NULL REFERENCES public.clube_vendas(id) ON DELETE CASCADE,
  servico_id uuid REFERENCES public.servicos(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.cartoes_presente (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  codigo text NOT NULL DEFAULT upper(substr(replace(gen_random_uuid()::text,'-',''),1,8)),
  comprador text NOT NULL DEFAULT '' CHECK (length(comprador) <= 120),
  presenteado text NOT NULL CHECK (length(presenteado) BETWEEN 1 AND 120),
  mensagem text NOT NULL DEFAULT '' CHECK (length(mensagem) <= 300),
  valor numeric NOT NULL CHECK (valor > 0 AND valor <= 100000),
  saldo numeric NOT NULL CHECK (saldo >= 0),
  forma_pagamento text,
  validade date,
  status text NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo','cancelado')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (barbearia_id, codigo)
);
CREATE TABLE public.cartao_usos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  barbearia_id uuid NOT NULL REFERENCES public.barbearias(id) ON DELETE CASCADE,
  cartao_id uuid NOT NULL REFERENCES public.cartoes_presente(id) ON DELETE CASCADE,
  valor numeric NOT NULL CHECK (valor > 0),
  descricao text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.clube_planos, public.clube_plano_servicos, public.clube_vendas, public.clube_usos, public.cartoes_presente, public.cartao_usos TO authenticated;
GRANT ALL ON public.clube_planos, public.clube_plano_servicos, public.clube_vendas, public.clube_usos, public.cartoes_presente, public.cartao_usos TO service_role;
GRANT USAGE ON SEQUENCE public.clube_vendas_numero TO authenticated, service_role;

ALTER TABLE public.clube_planos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clube_plano_servicos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clube_vendas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clube_usos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cartoes_presente ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cartao_usos ENABLE ROW LEVEL SECURITY;
CREATE POLICY dono_planos ON public.clube_planos FOR ALL TO authenticated USING (public.owns_barbearia(barbearia_id)) WITH CHECK (public.owns_barbearia(barbearia_id));
CREATE POLICY dono_plano_servicos ON public.clube_plano_servicos FOR ALL TO authenticated USING (public.owns_barbearia(barbearia_id)) WITH CHECK (public.owns_barbearia(barbearia_id));
CREATE POLICY dono_vendas ON public.clube_vendas FOR ALL TO authenticated USING (public.owns_barbearia(barbearia_id)) WITH CHECK (public.owns_barbearia(barbearia_id));
CREATE POLICY dono_usos ON public.clube_usos FOR ALL TO authenticated USING (public.owns_barbearia(barbearia_id)) WITH CHECK (public.owns_barbearia(barbearia_id));
CREATE POLICY dono_cartoes ON public.cartoes_presente FOR ALL TO authenticated USING (public.owns_barbearia(barbearia_id)) WITH CHECK (public.owns_barbearia(barbearia_id));
CREATE POLICY dono_cartao_usos ON public.cartao_usos FOR ALL TO authenticated USING (public.owns_barbearia(barbearia_id)) WITH CHECK (public.owns_barbearia(barbearia_id));

-- Vínculos e itens do plano devem ser da mesma barbearia.
CREATE OR REPLACE FUNCTION public.clube_plano_servicos_validar() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.clube_planos WHERE id = NEW.plano_id AND barbearia_id = NEW.barbearia_id) THEN RAISE EXCEPTION 'Plano de outra barbearia.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.servicos WHERE id = NEW.servico_id AND barbearia_id = NEW.barbearia_id) THEN RAISE EXCEPTION 'Serviço de outra barbearia.'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER clube_plano_servicos_validar BEFORE INSERT OR UPDATE ON public.clube_plano_servicos FOR EACH ROW EXECUTE FUNCTION public.clube_plano_servicos_validar();

-- Venda: preço, tipo, validade e itens vêm do plano, nunca do navegador.
CREATE OR REPLACE FUNCTION public.clube_vendas_preencher() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p public.clube_planos;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    NEW.barbearia_id := OLD.barbearia_id; NEW.plano_id := OLD.plano_id; NEW.preco := OLD.preco; NEW.tipo := OLD.tipo;
    NEW.itens := OLD.itens; NEW.numero := OLD.numero; NEW.plano_nome := OLD.plano_nome; NEW.inicio := OLD.inicio; NEW.validade := OLD.validade;
    RETURN NEW;
  END IF;
  SELECT * INTO p FROM public.clube_planos WHERE id = NEW.plano_id AND barbearia_id = NEW.barbearia_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Plano não encontrado.'; END IF;
  IF NOT p.ativo THEN RAISE EXCEPTION 'Este plano está desativado.'; END IF;
  IF NEW.cliente_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.clientes WHERE id = NEW.cliente_id AND barbearia_id = NEW.barbearia_id) THEN RAISE EXCEPTION 'Cliente de outra barbearia.'; END IF;
  NEW.tipo := p.tipo; NEW.preco := p.preco; NEW.plano_nome := p.nome; NEW.status := 'ativo';
  NEW.inicio := coalesce(NEW.inicio, current_date);
  NEW.validade := NEW.inicio + p.duracao_dias;
  NEW.itens := coalesce((SELECT jsonb_agg(jsonb_build_object('servico_id', s.servico_id, 'nome', sv.nome, 'quantidade', s.quantidade))
    FROM public.clube_plano_servicos s JOIN public.servicos sv ON sv.id = s.servico_id WHERE s.plano_id = p.id), '[]');
  RETURN NEW;
END $$;
CREATE TRIGGER clube_vendas_preencher BEFORE INSERT OR UPDATE ON public.clube_vendas FOR EACH ROW EXECUTE FUNCTION public.clube_vendas_preencher();

-- Uso: venda ativa, dentro da validade, serviço incluído e com sessões restantes (pacote).
CREATE OR REPLACE FUNCTION public.clube_usos_validar() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v public.clube_vendas; item jsonb; usados integer;
BEGIN
  SELECT * INTO v FROM public.clube_vendas WHERE id = NEW.venda_id AND barbearia_id = NEW.barbearia_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Venda não encontrada.'; END IF;
  IF v.status <> 'ativo' THEN RAISE EXCEPTION 'Esta venda está cancelada.'; END IF;
  IF v.validade IS NOT NULL AND (now() AT TIME ZONE (SELECT fuso FROM public.barbearias WHERE id = v.barbearia_id))::date > v.validade THEN RAISE EXCEPTION 'Validade vencida.'; END IF;
  SELECT x INTO item FROM jsonb_array_elements(v.itens) x WHERE x->>'servico_id' = NEW.servico_id::text;
  IF item IS NULL THEN RAISE EXCEPTION 'Serviço não incluído neste plano.'; END IF;
  IF v.tipo = 'pacote' AND (item->>'quantidade') IS NOT NULL THEN
    SELECT count(*) INTO usados FROM public.clube_usos WHERE venda_id = v.id AND servico_id = NEW.servico_id;
    IF usados >= (item->>'quantidade')::int THEN RAISE EXCEPTION 'Todas as sessões deste serviço já foram usadas.'; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER clube_usos_validar BEFORE INSERT ON public.clube_usos FOR EACH ROW EXECUTE FUNCTION public.clube_usos_validar();

-- Cartão presente: saldo nasce igual ao valor; resgate desconta com trava.
CREATE OR REPLACE FUNCTION public.cartoes_presente_antes() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN NEW.saldo := NEW.valor; NEW.status := 'ativo';
  ELSE NEW.barbearia_id := OLD.barbearia_id; NEW.valor := OLD.valor; NEW.codigo := OLD.codigo;
    IF current_setting('app.cartao_uso', true) IS DISTINCT FROM '1' THEN NEW.saldo := OLD.saldo; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER cartoes_presente_antes BEFORE INSERT OR UPDATE ON public.cartoes_presente FOR EACH ROW EXECUTE FUNCTION public.cartoes_presente_antes();

CREATE OR REPLACE FUNCTION public.cartao_usos_aplicar() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.cartoes_presente;
BEGIN
  SELECT * INTO c FROM public.cartoes_presente WHERE id = NEW.cartao_id AND barbearia_id = NEW.barbearia_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Cartão não encontrado.'; END IF;
  IF c.status <> 'ativo' THEN RAISE EXCEPTION 'Cartão cancelado.'; END IF;
  IF c.validade IS NOT NULL AND current_date > c.validade THEN RAISE EXCEPTION 'Cartão vencido.'; END IF;
  IF NEW.valor > c.saldo THEN RAISE EXCEPTION 'Saldo insuficiente: R$ %.', to_char(c.saldo, 'FM999990D00'); END IF;
  PERFORM set_config('app.cartao_uso', '1', true);
  UPDATE public.cartoes_presente SET saldo = saldo - NEW.valor WHERE id = c.id;
  PERFORM set_config('app.cartao_uso', '0', true);
  RETURN NEW;
END $$;
CREATE TRIGGER cartao_usos_aplicar BEFORE INSERT ON public.cartao_usos FOR EACH ROW EXECUTE FUNCTION public.cartao_usos_aplicar();

CREATE INDEX idx_clube_vendas ON public.clube_vendas (barbearia_id, created_at DESC);
CREATE INDEX idx_clube_usos ON public.clube_usos (venda_id);
CREATE INDEX idx_cartao_usos ON public.cartao_usos (cartao_id);