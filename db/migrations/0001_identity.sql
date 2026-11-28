-- 0001_identity.sql
-- Identidade, permissões, sessões, perfis e registo de ficheiros (assets).
-- NÃO EXECUTADO: sem PostgreSQL no ambiente de desenho. Ver db/README.md para o comando de verificação.
-- Aplicar com: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 --single-transaction -f <ficheiro>
-- Requer PostgreSQL >= 13 (gen_random_uuid() nativo). Sem extensões neste ficheiro.

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- users: UMA conta por pessoa (leitor e escritor partilham a mesma linha).
-- O papel de escritor vem de user_roles, não de uma conta separada.
-- ---------------------------------------------------------------------------
CREATE TABLE users (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email               text,
  email_verified_at   timestamptz,
  username            text NOT NULL,
  password_hash       text,
  password_algo       text,
  must_reset_password boolean NOT NULL DEFAULT false,
  status              text NOT NULL DEFAULT 'active',
  legacy_id           integer,                      -- id no backend legado (CraoB), se migrado
  last_login_at       timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  deleted_at          timestamptz,
  CONSTRAINT users_username_format CHECK (username ~ '^[a-z0-9_]{3,30}$'),
  CONSTRAINT users_email_format    CHECK (email IS NULL OR (position('@' in email) > 1 AND char_length(email) <= 254)),
  -- Só contas migradas do legado (que não tinham email) podem existir sem email.
  CONSTRAINT users_email_required  CHECK (email IS NOT NULL OR legacy_id IS NOT NULL),
  CONSTRAINT users_status_valid    CHECK (status IN ('active','suspended','banned','deleted')),
  CONSTRAINT users_algo_valid      CHECK (password_algo IS NULL OR password_algo IN ('argon2id','bcrypt')),
  CONSTRAINT users_password_pair   CHECK ((password_hash IS NULL) = (password_algo IS NULL))
);
CREATE UNIQUE INDEX users_username_uq   ON users (username);
CREATE UNIQUE INDEX users_email_lower_uq ON users (lower(email)) WHERE email IS NOT NULL;
CREATE UNIQUE INDEX users_legacy_id_uq  ON users (legacy_id) WHERE legacy_id IS NOT NULL;
CREATE TRIGGER users_set_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMENT ON COLUMN users.password_algo IS 'bcrypt = hash importado do legado; é reescrito para argon2id no 1.º login bem-sucedido.';
COMMENT ON COLUMN users.username IS 'Sempre minúsculas (CHECK). O nome de apresentação está em user_profiles.display_name.';

-- ---------------------------------------------------------------------------
-- Papéis e permissões (RBAC). Permissões por propriedade (ex.: "autor da obra")
-- NÃO estão aqui: são regras de código verificadas no backend (ver docs/04).
-- ---------------------------------------------------------------------------
CREATE TABLE roles (
  key         text PRIMARY KEY,
  description text NOT NULL,
  CONSTRAINT roles_key_format CHECK (key ~ '^[a-z_]{3,30}$')
);
CREATE TABLE permissions (
  key         text PRIMARY KEY,
  description text NOT NULL,
  CONSTRAINT permissions_key_format CHECK (key ~ '^[a-z_]+\.[a-z_]+$')
);
CREATE TABLE role_permissions (
  role_key       text NOT NULL REFERENCES roles(key)       ON DELETE CASCADE,
  permission_key text NOT NULL REFERENCES permissions(key) ON DELETE CASCADE,
  PRIMARY KEY (role_key, permission_key)
);
CREATE TABLE user_roles (
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_key   text NOT NULL REFERENCES roles(key),
  granted_by uuid REFERENCES users(id),
  granted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, role_key)
);
CREATE INDEX user_roles_role_idx ON user_roles (role_key);

-- ---------------------------------------------------------------------------
-- Sessões opacas (revogáveis). O token em claro NUNCA é guardado: só o SHA-256.
-- Mesmo mecanismo para web (cookie httpOnly) e nativo (Authorization: Bearer).
-- ---------------------------------------------------------------------------
CREATE TABLE sessions (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash   bytea NOT NULL,
  client       text NOT NULL DEFAULT 'web',
  user_agent   text,
  ip           inet,
  created_at   timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  expires_at   timestamptz NOT NULL,
  revoked_at   timestamptz,
  CONSTRAINT sessions_client_valid CHECK (client IN ('web','android','ios')),
  CONSTRAINT sessions_hash_len     CHECK (octet_length(token_hash) = 32),
  CONSTRAINT sessions_expiry_after_create CHECK (expires_at > created_at)
);
CREATE UNIQUE INDEX sessions_token_hash_uq ON sessions (token_hash);
CREATE INDEX sessions_user_active_idx ON sessions (user_id) WHERE revoked_at IS NULL;
CREATE INDEX sessions_expires_idx ON sessions (expires_at);

-- Tokens de uso único: verificação de email e recuperação de palavra-passe.
CREATE TABLE auth_tokens (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose    text NOT NULL,
  token_hash bytea NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at    timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT auth_tokens_purpose_valid CHECK (purpose IN ('verify_email','reset_password')),
  CONSTRAINT auth_tokens_hash_len      CHECK (octet_length(token_hash) = 32)
);
CREATE UNIQUE INDEX auth_tokens_hash_uq ON auth_tokens (token_hash);
CREATE INDEX auth_tokens_user_idx ON auth_tokens (user_id, purpose) WHERE used_at IS NULL;

-- ---------------------------------------------------------------------------
-- assets: metadados de ficheiros no R2 (nunca o binário). work_id/chapter_id
-- ganham FK em 0002 (as tabelas ainda não existem aqui).
-- ---------------------------------------------------------------------------
CREATE TABLE assets (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id      uuid NOT NULL REFERENCES users(id),
  purpose       text NOT NULL,
  visibility    text NOT NULL,
  bucket        text NOT NULL,
  object_key    text NOT NULL,
  mime_type     text NOT NULL,
  byte_size     bigint NOT NULL,
  width         integer,
  height        integer,
  sha256        bytea,
  alt_text      text,
  status        text NOT NULL DEFAULT 'pending',
  work_id       uuid,
  chapter_id    uuid,
  created_at    timestamptz NOT NULL DEFAULT now(),
  confirmed_at  timestamptz,
  orphaned_at   timestamptz,
  deleted_at    timestamptz,
  CONSTRAINT assets_purpose_valid CHECK (purpose IN ('cover','banner','avatar','chapter_image','chapter_page')),
  CONSTRAINT assets_visibility_valid CHECK (visibility IN ('public','private')),
  -- Imagens de capítulos são SEMPRE privadas (entregues por URL assinada após verificar acesso).
  CONSTRAINT assets_visibility_by_purpose CHECK ((purpose IN ('chapter_image','chapter_page')) = (visibility = 'private')),
  -- SVG fica de fora de propósito (vetor de XSS).
  CONSTRAINT assets_mime_valid CHECK (mime_type IN ('image/jpeg','image/png','image/webp','image/avif')),
  CONSTRAINT assets_size_valid CHECK (byte_size > 0 AND byte_size <= 15728640),
  CONSTRAINT assets_dims_valid CHECK ((width IS NULL OR width > 0) AND (height IS NULL OR height > 0)),
  CONSTRAINT assets_status_valid CHECK (status IN ('pending','ready','orphaned','deleted')),
  CONSTRAINT assets_sha_len CHECK (sha256 IS NULL OR octet_length(sha256) = 32)
);
CREATE UNIQUE INDEX assets_bucket_key_uq ON assets (bucket, object_key);
CREATE INDEX assets_owner_idx ON assets (owner_id, created_at DESC);
CREATE INDEX assets_gc_idx ON assets (status, created_at) WHERE status IN ('pending','orphaned');

-- ---------------------------------------------------------------------------
-- Perfis. Privacidade: por omissão o que é "pessoal" fica oculto (opt-in).
-- ---------------------------------------------------------------------------
CREATE TABLE user_profiles (
  user_id            uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  display_name       text NOT NULL,
  bio                text,
  avatar_asset_id    uuid REFERENCES assets(id) ON DELETE SET NULL,
  show_library       boolean NOT NULL DEFAULT false,
  show_following     boolean NOT NULL DEFAULT false,
  show_reading_stats boolean NOT NULL DEFAULT false,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_profiles_name_len CHECK (char_length(btrim(display_name)) BETWEEN 1 AND 60),
  CONSTRAINT user_profiles_bio_len  CHECK (bio IS NULL OR char_length(bio) <= 1000)
);
CREATE TRIGGER user_profiles_set_updated_at BEFORE UPDATE ON user_profiles FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Existir uma linha aqui = o utilizador tem perfil de escritor (CRAO).
CREATE TABLE author_profiles (
  user_id             uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  author_bio          text,
  banner_asset_id     uuid REFERENCES assets(id) ON DELETE SET NULL,
  show_stats          boolean NOT NULL DEFAULT true,
  show_ratings        boolean NOT NULL DEFAULT true,
  show_follower_count boolean NOT NULL DEFAULT true,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT author_profiles_bio_len CHECK (author_bio IS NULL OR char_length(author_bio) <= 2000)
);
CREATE TRIGGER author_profiles_set_updated_at BEFORE UPDATE ON author_profiles FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE profile_links (
  id       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id  uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  platform text NOT NULL,
  url      text NOT NULL,
  position smallint NOT NULL DEFAULT 0,
  CONSTRAINT profile_links_platform_valid CHECK (platform IN ('facebook','instagram','x','tiktok','youtube','whatsapp','website','other')),
  CONSTRAINT profile_links_url_https CHECK (url ~ '^https://' AND char_length(url) <= 300)
);
CREATE UNIQUE INDEX profile_links_user_platform_uq ON profile_links (user_id, platform);
