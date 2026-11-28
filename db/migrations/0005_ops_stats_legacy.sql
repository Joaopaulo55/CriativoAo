-- 0005_ops_stats_legacy.sql
-- Auditoria administrativa, destaques, estatísticas/rankings, mapa de migração do legado.
-- NÃO EXECUTADO. Depende de 0001–0004.

-- Registo administrativo APPEND-ONLY. Em produção, o utilizador da aplicação deve ter só INSERT/SELECT aqui:
--   REVOKE UPDATE, DELETE, TRUNCATE ON admin_logs FROM <role_da_app>;   (nome do role depende da Aiven)
CREATE TABLE admin_logs (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id    uuid REFERENCES users(id),
  action      text NOT NULL,
  target_type text,
  target_id   text,
  reason      text,
  metadata    jsonb NOT NULL DEFAULT '{}'::jsonb,
  ip          inet,
  created_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT admin_logs_action_fmt CHECK (action ~ '^[a-z_]+\.[a-z_]+$')   -- ex.: access.grant, work.approve
);
CREATE INDEX admin_logs_created_idx ON admin_logs (created_at DESC);
CREATE INDEX admin_logs_target_idx  ON admin_logs (target_type, target_id);
CREATE INDEX admin_logs_actor_idx   ON admin_logs (actor_id, created_at DESC);

CREATE TABLE featured_slots (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  work_id    uuid NOT NULL REFERENCES works(id) ON DELETE CASCADE,
  placement  text NOT NULL,
  format_id  smallint REFERENCES formats(id),
  genre_id   integer  REFERENCES genres(id),
  position   smallint NOT NULL DEFAULT 0,
  starts_at  timestamptz NOT NULL DEFAULT now(),
  ends_at    timestamptz,
  created_by uuid NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT featured_placement_valid CHECK (placement IN ('home_hero','home_carousel','format_page','genre_page')),
  CONSTRAINT featured_window_valid CHECK (ends_at IS NULL OR ends_at > starts_at),
  CONSTRAINT featured_scope_valid CHECK (
    (placement = 'format_page' AND format_id IS NOT NULL) OR
    (placement = 'genre_page'  AND genre_id  IS NOT NULL) OR
    (placement IN ('home_hero','home_carousel'))
  )
);
CREATE INDEX featured_active_idx ON featured_slots (placement, position, starts_at);

-- Eventos de visualização deduplicados: 1 por (capítulo, leitor, dia). viewer_key = SHA-256 de
-- (user_id) ou (hash anónimo com sal secreto) — nunca IP/UA em claro. Retenção sugerida: 90 dias
-- (agregar em work_daily_stats antes de apagar).
CREATE TABLE chapter_view_events (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  work_id    uuid NOT NULL REFERENCES works(id)    ON DELETE CASCADE,
  chapter_id uuid NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  viewer_key bytea NOT NULL,
  day        date  NOT NULL DEFAULT current_date,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT cve_key_len CHECK (octet_length(viewer_key) = 32)
);
CREATE UNIQUE INDEX cve_dedup_uq ON chapter_view_events (chapter_id, viewer_key, day);
CREATE INDEX cve_work_day_idx ON chapter_view_events (work_id, day);

CREATE TABLE work_daily_stats (
  work_id        uuid NOT NULL REFERENCES works(id) ON DELETE CASCADE,
  day            date NOT NULL,
  views          integer NOT NULL DEFAULT 0,
  unique_readers integer NOT NULL DEFAULT 0,
  PRIMARY KEY (work_id, day),
  CONSTRAINT wds_nonneg CHECK (views >= 0 AND unique_readers >= 0)
);

-- Contadores denormalizados (1:1 com works). Mantidos pela aplicação na mesma transação do evento
-- e reconciliados por um job noturno que recalcula a partir das tabelas de origem.
-- Ficam fora de "works" para não gerar escritas quentes nem alterar works.updated_at a cada visualização.
CREATE TABLE work_stats (
  work_id        uuid PRIMARY KEY REFERENCES works(id) ON DELETE CASCADE,
  chapter_count  integer NOT NULL DEFAULT 0,
  view_count     bigint  NOT NULL DEFAULT 0,
  rating_count   integer NOT NULL DEFAULT 0,
  rating_sum     integer NOT NULL DEFAULT 0,
  favorite_count integer NOT NULL DEFAULT 0,
  reading_count  integer NOT NULL DEFAULT 0,
  updated_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ws_nonneg CHECK (chapter_count >= 0 AND view_count >= 0 AND rating_count >= 0 AND rating_sum >= 0 AND favorite_count >= 0 AND reading_count >= 0),
  CONSTRAINT ws_rating_bounds CHECK (rating_sum >= rating_count AND rating_sum <= rating_count * 5)
);

-- Pontuações de ranking recalculadas por job (critérios em docs/07-rankings.md).
CREATE TABLE work_ranking_scores (
  work_id          uuid PRIMARY KEY REFERENCES works(id) ON DELETE CASCADE,
  bayes_rating     numeric(4,3),
  popularity_score double precision NOT NULL DEFAULT 0,
  trending_score   double precision NOT NULL DEFAULT 0,
  reads_30d        integer NOT NULL DEFAULT 0,
  computed_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX wrs_popularity_idx ON work_ranking_scores (popularity_score DESC);
CREATE INDEX wrs_trending_idx   ON work_ranking_scores (trending_score DESC);
CREATE INDEX wrs_rating_idx     ON work_ranking_scores (bayes_rating DESC NULLS LAST);
CREATE INDEX wrs_reads_idx      ON work_ranking_scores (reads_30d DESC);

-- Mapa idempotente da migração: re-executar o importador não duplica nada.
CREATE TABLE legacy_import_map (
  legacy_system text NOT NULL,
  legacy_type   text NOT NULL,
  legacy_id     text NOT NULL,
  entity_type   text NOT NULL,
  entity_id     uuid NOT NULL,
  source_sha256 text,
  imported_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (legacy_system, legacy_type, legacy_id),
  CONSTRAINT lim_system_valid CHECK (legacy_system IN ('site_repo','crao_backend'))
);
CREATE INDEX lim_entity_idx ON legacy_import_map (entity_type, entity_id);

CREATE TRIGGER work_stats_set_updated_at BEFORE UPDATE ON work_stats FOR EACH ROW EXECUTE FUNCTION set_updated_at();
