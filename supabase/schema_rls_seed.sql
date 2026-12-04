-- ============================================================================
-- CLIMACONTROL HVAC - SCHEMA MULTI-TENANT, RLS, STORAGE HTTPS & SEED INICIAL
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. TABELAS PRINCIPAIS
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.empresas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL,
  cnpj TEXT UNIQUE NOT NULL,
  email_contato TEXT,
  telefone TEXT,
  logo_url TEXT CHECK (logo_url IS NULL OR logo_url LIKE 'https://%'),
  ativo BOOLEAN NOT NULL DEFAULT true,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.configuracoes_ambiente (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id UUID UNIQUE NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  modulo_financeiro_detalhado BOOLEAN NOT NULL DEFAULT true,
  modulo_agenda_avancada BOOLEAN NOT NULL DEFAULT true,
  campos_extras_aparelho BOOLEAN NOT NULL DEFAULT true,
  cor_primaria_custom TEXT NOT NULL DEFAULT '#1D4ED8',
  exibir_logo_topo BOOLEAN NOT NULL DEFAULT true,
  subtitulo_app TEXT NOT NULL DEFAULT 'Gestão Técnica HVAC',
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.usuarios (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  empresa_id UUID REFERENCES public.empresas(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  perfil TEXT NOT NULL CHECK (perfil IN ('super_admin', 'gestor', 'tecnico')),
  telefone TEXT,
  ativo BOOLEAN NOT NULL DEFAULT true,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_empresa_por_perfil CHECK (
    (perfil = 'super_admin' AND empresa_id IS NULL) OR
    (perfil IN ('gestor', 'tecnico') AND empresa_id IS NOT NULL)
  )
);

CREATE TABLE IF NOT EXISTS public.clientes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id UUID NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  telefone_whatsapp TEXT NOT NULL,
  observacoes TEXT,
  aparelhos_info JSONB NOT NULL DEFAULT '[]'::jsonb,
  cep TEXT,
  rua TEXT NOT NULL,
  numero TEXT NOT NULL,
  complemento_referencia TEXT,
  bairro TEXT NOT NULL,
  cidade TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'GO',
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  link_maps TEXT,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.servicos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id UUID NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  cliente_id UUID NOT NULL REFERENCES public.clientes(id) ON DELETE RESTRICT,
  tecnico_id UUID REFERENCES public.usuarios(id) ON DELETE SET NULL,
  data_agendamento DATE NOT NULL,
  hora_agendamento TIME NOT NULL,
  tipo_servico TEXT NOT NULL CHECK (
    tipo_servico IN ('Instalacao', 'Limpeza', 'Manutencao', 'Recarga de Gas', 'Reparo')
  ),
  descricao TEXT,
  valor NUMERIC(10,2) NOT NULL DEFAULT 0.00 CHECK (valor >= 0),
  feito BOOLEAN NOT NULL DEFAULT false,
  concluido_em TIMESTAMPTZ,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.logs_sincronizacao (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id UUID REFERENCES public.empresas(id) ON DELETE SET NULL,
  evento TEXT NOT NULL,
  status_http INTEGER NOT NULL DEFAULT 200,
  latencia_ms INTEGER NOT NULL DEFAULT 35,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Índices para performance multi-tenant
CREATE INDEX IF NOT EXISTS idx_usuarios_empresa ON public.usuarios(empresa_id);
CREATE INDEX IF NOT EXISTS idx_clientes_empresa ON public.clientes(empresa_id);
CREATE INDEX IF NOT EXISTS idx_servicos_empresa_data ON public.servicos(empresa_id, data_agendamento);
CREATE INDEX IF NOT EXISTS idx_servicos_feito ON public.servicos(empresa_id, feito);

-- Gatilho automático para criar configuração padrão ao cadastrar empresa
CREATE OR REPLACE FUNCTION public.fn_criar_config_padrao_empresa()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  INSERT INTO public.configuracoes_ambiente (empresa_id)
  VALUES (NEW.id)
  ON CONFLICT (empresa_id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_empresa_config_padrao ON public.empresas;
CREATE TRIGGER trg_empresa_config_padrao
AFTER INSERT ON public.empresas
FOR EACH ROW EXECUTE FUNCTION public.fn_criar_config_padrao_empresa();

-- ----------------------------------------------------------------------------
-- 2. FUNÇÕES AUXILIARES DE SEGURANÇA (SEM RECURSÃO DE RLS)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.usuarios
    WHERE id = auth.uid()
      AND perfil = 'super_admin'
      AND ativo = true
  );
$$;

CREATE OR REPLACE FUNCTION public.current_empresa_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT u.empresa_id
  FROM public.usuarios u
  INNER JOIN public.empresas e ON e.id = u.empresa_id
  WHERE u.id = auth.uid()
    AND u.ativo = true
    AND e.ativo = true
  LIMIT 1;
$$;

-- ----------------------------------------------------------------------------
-- 3. POLÍTICAS DE ROW LEVEL SECURITY (RLS)
-- ----------------------------------------------------------------------------

ALTER TABLE public.empresas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.configuracoes_ambiente ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.usuarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clientes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.servicos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.logs_sincronizacao ENABLE ROW LEVEL SECURITY;

-- EMPRESAS
CREATE POLICY "Super Admin gerencia todas as empresas"
ON public.empresas FOR ALL
USING (public.is_super_admin())
WITH CHECK (public.is_super_admin());

CREATE POLICY "Usuario visualiza apenas sua propria empresa"
ON public.empresas FOR SELECT
USING (id = public.current_empresa_id() AND ativo = true);

-- CONFIGURACOES_AMBIENTE
CREATE POLICY "Super Admin gerencia todas as configuracoes"
ON public.configuracoes_ambiente FOR ALL
USING (public.is_super_admin())
WITH CHECK (public.is_super_admin());

CREATE POLICY "Empresa visualiza apenas suas configuracoes"
ON public.configuracoes_ambiente FOR SELECT
USING (empresa_id = public.current_empresa_id());

-- USUARIOS
CREATE POLICY "Super Admin gerencia todos os usuarios"
ON public.usuarios FOR ALL
USING (public.is_super_admin())
WITH CHECK (public.is_super_admin());

CREATE POLICY "Usuario visualiza colegas da mesma empresa"
ON public.usuarios FOR SELECT
USING (empresa_id = public.current_empresa_id());

-- CLIENTES (Isolamento estrito por empresa_id)
CREATE POLICY "Super Admin acesso auditoria clientes"
ON public.clientes FOR SELECT
USING (public.is_super_admin());

CREATE POLICY "Empresa gerencia apenas seus proprios clientes"
ON public.clientes FOR ALL
USING (empresa_id = public.current_empresa_id())
WITH CHECK (empresa_id = public.current_empresa_id());

-- SERVICOS (Isolamento estrito por empresa_id)
CREATE POLICY "Super Admin acesso auditoria servicos"
ON public.servicos FOR SELECT
USING (public.is_super_admin());

CREATE POLICY "Empresa gerencia apenas seus proprios servicos"
ON public.servicos FOR ALL
USING (empresa_id = public.current_empresa_id())
WITH CHECK (empresa_id = public.current_empresa_id());

-- LOGS DE SINCRONIZACAO
CREATE POLICY "Super Admin visualiza todos os logs"
ON public.logs_sincronizacao FOR ALL
USING (public.is_super_admin())
WITH CHECK (public.is_super_admin());

CREATE POLICY "Empresas registram logs de sincronizacao"
ON public.logs_sincronizacao FOR INSERT
WITH CHECK (empresa_id = public.current_empresa_id());

-- ----------------------------------------------------------------------------
-- 4. STORAGE HTTPS PARA LOGOS DAS EMPRESAS
-- ----------------------------------------------------------------------------

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'logos-empresas',
  'logos-empresas',
  true,
  2097152, -- 2MB
  ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']
)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Leitura publica HTTPS das logos"
ON storage.objects FOR SELECT
USING (bucket_id = 'logos-empresas');

CREATE POLICY "Super Admin faz upload e atualiza logos"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'logos-empresas' AND public.is_super_admin());

CREATE POLICY "Super Admin edita logos"
ON storage.objects FOR UPDATE
USING (bucket_id = 'logos-empresas' AND public.is_super_admin());

CREATE POLICY "Super Admin remove logos"
ON storage.objects FOR DELETE
USING (bucket_id = 'logos-empresas' AND public.is_super_admin());

-- Habilitar Realtime para atualizacao instantanea Feito / Nao Feito
ALTER PUBLICATION supabase_realtime ADD TABLE public.servicos;
ALTER PUBLICATION supabase_realtime ADD TABLE public.configuracoes_ambiente;

-- ----------------------------------------------------------------------------
-- 5. DADOS INICIAIS (SEED) PARA TESTE IMEDIATO
-- Senha padrao de todos os usuarios de teste: Senha@123
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.seed_registrar_auth_user(
  p_id UUID,
  p_email TEXT,
  p_senha TEXT,
  p_nome TEXT
) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = p_id) THEN
    INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at, confirmation_token, email_change,
      email_change_token_new, recovery_token
    ) VALUES (
      '00000000-0000-0000-0000-000000000000',
      p_id,
      'authenticated',
      'authenticated',
      p_email,
      crypt(p_senha, gen_salt('bf')),
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('nome', p_nome),
      now(),
      now(),
      '', '', '', ''
    );
  END IF;
END;
$$;

DO $$
DECLARE
  v_super_admin_id UUID := '11111111-1111-1111-1111-111111111111';
  v_emp_polaris UUID    := '22222222-2222-2222-2222-222222222222';
  v_emp_artico UUID     := '33333333-3333-3333-3333-333333333333';

  v_usr_carlos UUID     := '44444444-4444-4444-4444-444444444444';
  v_usr_lucas UUID      := '55555555-5555-5555-5555-555555555555';
  v_usr_fernanda UUID   := '66666666-6666-6666-6666-666666666666';
  v_usr_rafael UUID     := '77777777-7777-7777-7777-777777777777';

  v_cli_1 UUID          := '88888888-8888-8888-8888-888888888801';
  v_cli_2 UUID          := '88888888-8888-8888-8888-888888888802';
  v_cli_3 UUID          := '88888888-8888-8888-8888-888888888803';
  v_cli_4 UUID          := '88888888-8888-8888-8888-888888888804';
BEGIN
  -- 1. Empresas
  INSERT INTO public.empresas (id, nome, cnpj, email_contato, telefone, ativo)
  VALUES
    (v_emp_polaris, 'Polaris Climatização Ltda', '12.345.678/0001-90', 'contato@polarisclima.com.br', '(62) 99100-1122', true),
    (v_emp_artico, 'Ártico Refrigeração & HVAC', '98.765.432/0001-10', 'operacao@articohvac.com.br', '(62) 99200-3344', true)
  ON CONFLICT (id) DO NOTHING;

  -- Personalização inicial das empresas
  UPDATE public.configuracoes_ambiente
  SET subtitulo_app = 'Engenharia & Climatização Residencial',
      modulo_financeiro_detalhado = true,
      modulo_agenda_avancada = true,
      campos_extras_aparelho = true
  WHERE empresa_id = v_emp_polaris;

  UPDATE public.configuracoes_ambiente
  SET subtitulo_app = 'Manutenção Preventiva & Split',
      modulo_financeiro_detalhado = true,
      modulo_agenda_avancada = false,
      campos_extras_aparelho = true
  WHERE empresa_id = v_emp_artico;

  -- 2. Criar contas em auth.users
  PERFORM public.seed_registrar_auth_user(v_super_admin_id, 'admin@climacontrol.com.br', 'Senha@123', 'Administrador ClimaControl');
  PERFORM public.seed_registrar_auth_user(v_usr_carlos, 'carlos@polarisclima.com.br', 'Senha@123', 'Carlos Mendes');
  PERFORM public.seed_registrar_auth_user(v_usr_lucas, 'lucas@polarisclima.com.br', 'Senha@123', 'Lucas Oliveira');
  PERFORM public.seed_registrar_auth_user(v_usr_fernanda, 'fernanda@articohvac.com.br', 'Senha@123', 'Fernanda Souza');
  PERFORM public.seed_registrar_auth_user(v_usr_rafael, 'rafael@articohvac.com.br', 'Senha@123', 'Rafael Costa');

  -- 3. Perfis em public.usuarios
  INSERT INTO public.usuarios (id, empresa_id, nome, email, perfil, telefone, ativo)
  VALUES
    (v_super_admin_id, NULL, 'Administrador ClimaControl', 'admin@climacontrol.com.br', 'super_admin', '(62) 99999-0000', true),
    (v_usr_carlos, v_emp_polaris, 'Carlos Mendes', 'carlos@polarisclima.com.br', 'gestor', '(62) 99101-0001', true),
    (v_usr_lucas, v_emp_polaris, 'Lucas Oliveira', 'lucas@polarisclima.com.br', 'tecnico', '(62) 99101-0002', true),
    (v_usr_fernanda, v_emp_artico, 'Fernanda Souza', 'fernanda@articohvac.com.br', 'gestor', '(62) 99202-0001', true),
    (v_usr_rafael, v_emp_artico, 'Rafael Costa', 'rafael@articohvac.com.br', 'tecnico', '(62) 99202-0002', true)
  ON CONFLICT (id) DO NOTHING;

  -- 4. Clientes com endereços e localização GPS
  INSERT INTO public.clientes (
    id, empresa_id, nome, telefone_whatsapp, observacoes, aparelhos_info,
    cep, rua, numero, complemento_referencia, bairro, cidade, estado, latitude, longitude, link_maps
  ) VALUES
    (
      v_cli_1, v_emp_polaris, 'Dr. Henrique Vasconcelos', '5562998112233',
      'Portão eletrônico branco; tocar interfone 102.',
      '[{"marca":"Daikin","modelo":"Inverter R-32","btus":"18.000 BTUs","ambiente":"Sala de Estar"},{"marca":"LG","modelo":"Dual Inverter","btus":"12.000 BTUs","ambiente":"Suíte Master"}]'::jsonb,
      '74150-040', 'Rua 15', '420', 'Próximo ao Parque Vaca Brava', 'Setor Bueno', 'Goiânia', 'GO',
      -16.7088, -49.2683, 'https://www.google.com/maps/search/?api=1&query=-16.7088,-49.2683'
    ),
    (
      v_cli_2, v_emp_polaris, 'Mariana Albuquerque', '5562998445566',
      'Condensadora na varanda técnica (necessita escada 3m).',
      '[{"marca":"Samsung","modelo":"WindFree","btus":"24.000 BTUs","ambiente":"Área Gourmet"}]'::jsonb,
      '74810-180', 'Av. Deputado Jamel Cecílio', '2690', 'Condomínio Jardins, Torre B', 'Jardim Goiás', 'Goiânia', 'GO',
      -16.7042, -49.2398, 'https://www.google.com/maps/search/?api=1&query=-16.7042,-49.2398'
    ),
    (
      v_cli_3, v_emp_artico, 'Clínica Odontológica Sorriso', '5562997223344',
      'Atender preferencialmente após as 13h.',
      '[{"marca":"Carrier","modelo":"Cassete 4 Vias","btus":"36.000 BTUs","ambiente":"Recepção"}]'::jsonb,
      '74115-010', 'Av. República do Líbano', '1540', 'Em frente à praça', 'Setor Oeste', 'Goiânia', 'GO',
      -16.6821, -49.2675, 'https://www.google.com/maps/search/?api=1&query=-16.6821,-49.2675'
    ),
    (
      v_cli_4, v_emp_artico, 'Roberto Nogueira', '5562997556677',
      'Cachorro dócil no quintal.',
      '[{"marca":"Gree","modelo":"Eco Garden","btus":"9.000 BTUs","ambiente":"Escritório"}]'::jsonb,
      '74210-030', 'Rua T-37', '890', 'Casa esquina muro azul', 'Setor Bueno', 'Goiânia', 'GO',
      -16.7015, -49.2712, 'https://www.google.com/maps/search/?api=1&query=-16.7015,-49.2712'
    )
  ON CONFLICT (id) DO NOTHING;

  -- 5. Serviços agendados (hoje e próximos dias) com Feito / Não Feito
  INSERT INTO public.servicos (
    empresa_id, cliente_id, tecnico_id, data_agendamento, hora_agendamento,
    tipo_servico, descricao, valor, feito, concluido_em
  ) VALUES
    (v_emp_polaris, v_cli_1, v_usr_lucas, CURRENT_DATE, '08:30:00', 'Limpeza', 'Higienização completa com bactericida nos 2 splits Daikin e LG', 380.00, true, now() - interval '2 hours'),
    (v_emp_polaris, v_cli_2, v_usr_lucas, CURRENT_DATE, '14:00:00', 'Recarga de Gas', 'Verificação de vazamento e recarga de fluido R-410A', 450.00, false, NULL),
    (v_emp_polaris, v_cli_1, v_usr_carlos, CURRENT_DATE + 1, '10:00:00', 'Instalacao', 'Instalação Split Inverter 12.000 BTUs no quarto hóspedes', 690.00, false, NULL),
    (v_emp_artico, v_cli_3, v_usr_rafael, CURRENT_DATE, '09:00:00', 'Manutencao', 'Manutenção preventiva trimestral Cassete 36k + limpeza dreno', 520.00, true, now() - interval '1 hour'),
    (v_emp_artico, v_cli_4, v_usr_rafael, CURRENT_DATE, '15:30:00', 'Reparo', 'Troca de capacitor da condensadora e teste de pressão', 290.00, false, NULL);

  -- 6. Logs iniciais de sincronização HTTPS
  INSERT INTO public.logs_sincronizacao (empresa_id, evento, status_http, latencia_ms)
  VALUES
    (v_emp_polaris, 'Sincronização inicial de agenda e clientes via HTTPS', 200, 32),
    (v_emp_artico, 'Sincronização inicial de agenda e clientes via HTTPS', 200, 38);
END $$;

DROP FUNCTION IF EXISTS public.seed_registrar_auth_user(UUID, TEXT, TEXT, TEXT);
