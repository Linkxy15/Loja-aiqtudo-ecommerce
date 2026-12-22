-- ================================================================
--  AIQTUDO — Backend Supabase (PostgreSQL)
--  Execute este SQL no Supabase SQL Editor
--  Guia: https://supabase.com/dashboard → SQL Editor → New Query
-- ================================================================

-- 1. USUÁRIOS
CREATE TABLE IF NOT EXISTS users (
  id         BIGSERIAL PRIMARY KEY,
  name       TEXT NOT NULL,
  email      TEXT UNIQUE NOT NULL,
  password   TEXT NOT NULL,  -- hash PBKDF2 (pbkdf2$iter$salt$hash); nunca a senha em texto
  role       TEXT NOT NULL DEFAULT 'cliente', -- cliente | funcionario | admin
  avatar_emoji TEXT DEFAULT '',
  avatar_color TEXT DEFAULT '#7A1D3A',
  phone      TEXT DEFAULT '',
  is_default BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. PRODUTOS
CREATE TABLE IF NOT EXISTS products (
  id              BIGSERIAL PRIMARY KEY,
  name            TEXT NOT NULL,
  category        TEXT DEFAULT '',
  description     TEXT DEFAULT '',
  price_retail    NUMERIC(10,2) NOT NULL DEFAULT 0,
  price_wholesale NUMERIC(10,2) NOT NULL DEFAULT 0,
  stock           INT DEFAULT 0,          -- total (soma de size_stock quando há tamanhos)
  size_stock      JSONB DEFAULT '{}',     -- estoque por tamanho, ex.: {"P":3,"M":2,"G":0}
  sizes           TEXT DEFAULT '',
  image_url       TEXT DEFAULT '',
  image_data      TEXT DEFAULT '',  -- base64
  active          BOOLEAN DEFAULT TRUE,
  sales_count     INT DEFAULT 0,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- 3. PEDIDOS
CREATE TABLE IF NOT EXISTS orders (
  id              BIGSERIAL PRIMARY KEY,
  user_id         BIGINT REFERENCES users(id) ON DELETE SET NULL,
  user_name       TEXT NOT NULL,
  items           JSONB NOT NULL DEFAULT '[]',
  subtotal        NUMERIC(10,2) DEFAULT 0,
  desconto        NUMERIC(10,2) DEFAULT 0,
  cupom           TEXT DEFAULT '',
  frete           NUMERIC(10,2) DEFAULT 0,
  total           NUMERIC(10,2) DEFAULT 0,
  is_wholesale    BOOLEAN DEFAULT FALSE,
  total_items     INT DEFAULT 0,
  pagamento       TEXT DEFAULT 'cartao',
  entrega         TEXT DEFAULT 'entrega',
  endereco        JSONB DEFAULT '{}',
  status          TEXT DEFAULT 'Confirmado',
  payment_confirmed BOOLEAN DEFAULT FALSE,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- 4. MENSAGENS (chat)
CREATE TABLE IF NOT EXISTS messages (
  id         BIGSERIAL PRIMARY KEY,
  order_id   BIGINT REFERENCES orders(id) ON DELETE CASCADE,
  type       TEXT DEFAULT 'user',  -- user | system
  from_id    BIGINT REFERENCES users(id) ON DELETE SET NULL,
  from_name  TEXT NOT NULL,
  from_role  TEXT DEFAULT 'cliente',
  text       TEXT NOT NULL,
  read_by    JSONB DEFAULT '[]',  -- array de user_ids que leram
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. CONFIGURAÇÕES
CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value JSONB
);

-- CONTAS: este script NÃO cria usuários com senha conhecida.
-- No primeiro acesso ao site, a tela de login pede para criar a conta do Diretor.

-- APLICADO no projeto Supabase "aiqtudo" (sa-east-1) via migration schema_inicial_aiqtudo.
-- RLS (Row Level Security): NÃO ative ainda com o login atual (a chave anon faz todas as
-- operações e o site quebraria). A proteção completa exige migrar para o Supabase Auth.
-- Veja SEGURANCA.md, seção "Plano para publicar".

-- ================================================================
--  CONFIGURAÇÃO NO CÓDIGO (js/config.js)
-- ================================================================
-- Após criar o projeto no Supabase:
-- 1. Acesse: https://supabase.com/dashboard/project/SEU_PROJETO/settings/api
-- 2. Copie "Project URL" e "anon public" key
-- 3. Cole em js/config.js conforme indicado


-- Se a tabela products já existia sem estoque por tamanho:
-- ALTER TABLE products ADD COLUMN IF NOT EXISTS size_stock JSONB DEFAULT '{}';
