-- 0004_access_monetization.sql
-- Direitos de acesso a capítulos (entitlements) + ESTRUTURA de monetização.
-- NÃO EXECUTADO. Depende de 0001–0003.
--
-- ATENÇÃO — o que está e NÃO está operacional na v1:
--   * chapter_access      : OPERACIONAL (desbloqueio manual por admin/autor com auditoria obrigatória).
--   * wallets/ledger      : estrutura pronta; NENHUM endpoint da v1 as escreve, exceto ajuste manual de admin (futuro).
--   * purchases/payment_transactions/subscriptions : estrutura pronta, INATIVA. Não existe fornecedor de pagamento.
--     Nenhum código da v1 pode marcar uma transação como 'succeeded'; isso só poderá vir de um webhook
--     verificado de um fornecedor real, quando for escolhido.

CREATE TABLE wallets (
  user_id    uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  balance    bigint NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT wallets_balance_nonneg CHECK (balance >= 0)
);

-- Livro-razão append-only: o saldo é sempre explicável por soma dos movimentos.
CREATE TABLE wallet_ledger (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id         uuid NOT NULL REFERENCES users(id),
  delta           bigint NOT NULL,
  balance_after   bigint NOT NULL,
  reason          text NOT NULL,
  ref_type        text,
  ref_id          uuid,
  created_by      uuid REFERENCES users(id),
  note            text,
  idempotency_key text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ledger_delta_nonzero CHECK (delta <> 0),
  CONSTRAINT ledger_balance_nonneg CHECK (balance_after >= 0),
  CONSTRAINT ledger_reason_valid CHECK (reason IN ('purchase_coins','unlock_chapter','refund','promo','admin_adjustment')),
  CONSTRAINT ledger_admin_audit CHECK (reason <> 'admin_adjustment' OR (created_by IS NOT NULL AND note IS NOT NULL AND char_length(btrim(note)) >= 5))
);
CREATE UNIQUE INDEX ledger_idem_uq ON wallet_ledger (idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX ledger_user_idx ON wallet_ledger (user_id, created_at DESC);

CREATE TABLE purchases (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES users(id),
  kind            text NOT NULL,
  chapter_id      uuid REFERENCES chapters(id),
  coins_amount    integer,
  status          text NOT NULL DEFAULT 'pending',
  idempotency_key text NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  completed_at    timestamptz,
  CONSTRAINT purchases_kind_valid   CHECK (kind IN ('coin_pack','chapter_unlock','subscription')),
  CONSTRAINT purchases_status_valid CHECK (status IN ('pending','completed','failed','refunded')),
  CONSTRAINT purchases_chapter_kind CHECK ((kind = 'chapter_unlock') = (chapter_id IS NOT NULL)),
  CONSTRAINT purchases_coins_valid  CHECK (coins_amount IS NULL OR coins_amount > 0),
  CONSTRAINT purchases_done_has_date CHECK (status <> 'completed' OR completed_at IS NOT NULL)
);
CREATE UNIQUE INDEX purchases_idem_uq ON purchases (user_id, idempotency_key);
CREATE INDEX purchases_user_idx ON purchases (user_id, created_at DESC);

-- Sem DEFAULT em "provider" de propósito: não há fornecedor escolhido.
CREATE TABLE payment_transactions (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_id   uuid NOT NULL REFERENCES purchases(id),
  provider      text NOT NULL,
  provider_ref  text NOT NULL,
  amount_minor  bigint NOT NULL,
  currency      char(3) NOT NULL,
  status        text NOT NULL DEFAULT 'created',
  raw_event     jsonb,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ptx_amount_nonneg CHECK (amount_minor >= 0),
  CONSTRAINT ptx_currency_fmt  CHECK (currency ~ '^[A-Z]{3}$'),
  CONSTRAINT ptx_status_valid  CHECK (status IN ('created','pending','succeeded','failed','refunded','disputed'))
);
CREATE UNIQUE INDEX ptx_provider_ref_uq ON payment_transactions (provider, provider_ref);
CREATE INDEX ptx_purchase_idx ON payment_transactions (purchase_id);
CREATE TRIGGER ptx_set_updated_at BEFORE UPDATE ON payment_transactions FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- PREPARADO, INATIVO: assinaturas.
CREATE TABLE subscriptions (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            uuid NOT NULL REFERENCES users(id),
  scope              text NOT NULL,
  author_id          uuid REFERENCES author_profiles(user_id),
  plan_key           text NOT NULL,
  status             text NOT NULL DEFAULT 'active',
  current_period_end timestamptz NOT NULL,
  provider           text NOT NULL,
  provider_ref       text NOT NULL,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT subs_scope_valid  CHECK (scope IN ('platform','author')),
  CONSTRAINT subs_author_scope CHECK ((scope = 'author') = (author_id IS NOT NULL)),
  CONSTRAINT subs_status_valid CHECK (status IN ('active','past_due','canceled','expired'))
);
CREATE UNIQUE INDEX subs_provider_ref_uq ON subscriptions (provider, provider_ref);
CREATE INDEX subs_user_idx ON subscriptions (user_id, status);
CREATE TRIGGER subs_set_updated_at BEFORE UPDATE ON subscriptions FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- chapter_access: ÚNICA fonte de verdade de "este utilizador pode ler este capítulo bloqueado".
-- Concessão manual (admin_grant/author_grant) exige quem concedeu + motivo (>=5 caracteres).
-- ---------------------------------------------------------------------------
CREATE TABLE chapter_access (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES users(id),
  chapter_id    uuid NOT NULL REFERENCES chapters(id),
  source        text NOT NULL,
  purchase_id   uuid REFERENCES purchases(id),
  granted_by    uuid REFERENCES users(id),
  reason        text,
  granted_at    timestamptz NOT NULL DEFAULT now(),
  expires_at    timestamptz,
  revoked_at    timestamptz,
  revoked_by    uuid REFERENCES users(id),
  revoke_reason text,
  CONSTRAINT access_source_valid CHECK (source IN ('purchase','coins','subscription','promo','author_grant','admin_grant')),
  CONSTRAINT access_manual_audit CHECK (
    source NOT IN ('admin_grant','author_grant')
    OR (granted_by IS NOT NULL AND reason IS NOT NULL AND char_length(btrim(reason)) >= 5)
  ),
  CONSTRAINT access_purchase_source CHECK (source NOT IN ('purchase','coins') OR purchase_id IS NOT NULL),
  CONSTRAINT access_revoke_audit CHECK (revoked_at IS NULL OR (revoke_reason IS NOT NULL AND char_length(btrim(revoke_reason)) >= 5)),
  CONSTRAINT access_expiry_after_grant CHECK (expires_at IS NULL OR expires_at > granted_at)
);
-- No máximo UM direito não revogado por (utilizador, capítulo). Direitos expirados e não revogados são
-- reutilizados (UPDATE) pela aplicação ao voltar a conceder.
CREATE UNIQUE INDEX chapter_access_active_uq ON chapter_access (user_id, chapter_id) WHERE revoked_at IS NULL;
CREATE INDEX chapter_access_chapter_idx ON chapter_access (chapter_id) WHERE revoked_at IS NULL;
CREATE INDEX chapter_access_user_idx ON chapter_access (user_id, granted_at DESC);

CREATE TRIGGER wallets_set_updated_at BEFORE UPDATE ON wallets FOR EACH ROW EXECUTE FUNCTION set_updated_at();
