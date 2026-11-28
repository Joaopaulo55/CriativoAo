-- 0003_community.sql
-- Seguidores, biblioteca/favoritos, histórico de leitura, avaliações, comentários, denúncias, notificações.
-- NÃO EXECUTADO. Depende de 0001 e 0002.

-- Seguir ESCRITORES (não obras). Só quem tem author_profiles pode ser seguido.
CREATE TABLE follows (
  follower_id uuid NOT NULL REFERENCES users(id)                  ON DELETE CASCADE,
  author_id   uuid NOT NULL REFERENCES author_profiles(user_id)   ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (follower_id, author_id),
  CONSTRAINT follows_not_self CHECK (follower_id <> author_id)
);
CREATE INDEX follows_author_idx ON follows (author_id, created_at DESC);

-- Biblioteca pessoal. is_favorite = "favoritos"; shelf = estado de leitura. (Substitui a tabela "bookmarks" do rascunho do enunciado.)
CREATE TABLE library_entries (
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  work_id     uuid NOT NULL REFERENCES works(id) ON DELETE CASCADE,
  shelf       text NOT NULL DEFAULT 'plan_to_read',
  is_favorite boolean NOT NULL DEFAULT false,
  added_at    timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, work_id),
  CONSTRAINT library_shelf_valid CHECK (shelf IN ('reading','plan_to_read','completed','on_hold','dropped'))
);
CREATE INDEX library_user_updated_idx ON library_entries (user_id, updated_at DESC);
CREATE INDEX library_work_fav_idx     ON library_entries (work_id) WHERE is_favorite;
CREATE INDEX library_work_reading_idx ON library_entries (work_id) WHERE shelf = 'reading';
CREATE TRIGGER library_set_updated_at BEFORE UPDATE ON library_entries FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Histórico/progresso: 1 linha por (utilizador, capítulo). "Retomar" = a linha com last_read_at mais recente da obra.
-- progress 0..1 (fração do capítulo); anchor = id estável do parágrafo/bloco para retomar com precisão.
CREATE TABLE reading_history (
  user_id       uuid NOT NULL REFERENCES users(id)    ON DELETE CASCADE,
  chapter_id    uuid NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  work_id       uuid NOT NULL REFERENCES works(id)    ON DELETE CASCADE,
  progress      numeric(5,4) NOT NULL DEFAULT 0,
  anchor        text,
  completed_at  timestamptz,
  first_read_at timestamptz NOT NULL DEFAULT now(),
  last_read_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, chapter_id),
  CONSTRAINT reading_progress_range CHECK (progress >= 0 AND progress <= 1),
  CONSTRAINT reading_anchor_len CHECK (anchor IS NULL OR char_length(anchor) <= 64)
);
CREATE INDEX reading_user_work_idx ON reading_history (user_id, work_id, last_read_at DESC);
CREATE INDEX reading_user_recent_idx ON reading_history (user_id, last_read_at DESC);
CREATE INDEX reading_work_recent_idx ON reading_history (work_id, last_read_at DESC);

-- Avaliações: PK (utilizador, obra) => impossível multiplicar; reavaliar = UPDATE.
-- Regra "o autor não avalia a própria obra" é aplicada no backend (um CHECK não vê outras tabelas).
CREATE TABLE ratings (
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  work_id    uuid NOT NULL REFERENCES works(id) ON DELETE CASCADE,
  stars      smallint NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, work_id),
  CONSTRAINT ratings_stars_range CHECK (stars BETWEEN 1 AND 5)
);
CREATE INDEX ratings_work_idx ON ratings (work_id);
CREATE TRIGGER ratings_set_updated_at BEFORE UPDATE ON ratings FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Comentários em capítulos. Respostas: 1 nível (aplicado no backend: o pai tem de ter parent_id NULL).
CREATE TABLE comments (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  work_id        uuid NOT NULL REFERENCES works(id)    ON DELETE CASCADE,
  chapter_id     uuid NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  user_id        uuid NOT NULL REFERENCES users(id),
  parent_id      uuid REFERENCES comments(id) ON DELETE CASCADE,
  body           text NOT NULL,
  status         text NOT NULL DEFAULT 'visible',
  moderated_by   uuid REFERENCES users(id),
  moderation_reason text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  edited_at      timestamptz,
  deleted_at     timestamptz,
  CONSTRAINT comments_body_len CHECK (char_length(btrim(body)) BETWEEN 1 AND 2000),
  CONSTRAINT comments_status_valid CHECK (status IN ('visible','hidden','removed')),
  CONSTRAINT comments_mod_audit CHECK (status = 'visible' OR (moderated_by IS NOT NULL AND moderation_reason IS NOT NULL) OR deleted_at IS NOT NULL)
);
CREATE INDEX comments_chapter_top_idx ON comments (chapter_id, created_at DESC) WHERE parent_id IS NULL AND status = 'visible' AND deleted_at IS NULL;
CREATE INDEX comments_parent_idx ON comments (parent_id, created_at) WHERE parent_id IS NOT NULL;
CREATE INDEX comments_user_idx ON comments (user_id, created_at DESC);
CREATE INDEX comments_work_idx ON comments (work_id, created_at DESC);

-- Denúncias (comentários, obras, capítulos, utilizadores).
CREATE TABLE reports (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id     uuid NOT NULL REFERENCES users(id),
  target_type     text NOT NULL,
  target_id       uuid NOT NULL,
  reason          text NOT NULL,
  details         text,
  status          text NOT NULL DEFAULT 'open',
  resolved_by     uuid REFERENCES users(id),
  resolved_at     timestamptz,
  resolution_note text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT reports_target_valid CHECK (target_type IN ('comment','work','chapter','user')),
  CONSTRAINT reports_reason_valid CHECK (reason IN ('spam','abuse','hate','sexual','violence','copyright','other')),
  CONSTRAINT reports_status_valid CHECK (status IN ('open','reviewing','resolved','dismissed')),
  CONSTRAINT reports_details_len  CHECK (details IS NULL OR char_length(details) <= 1000),
  CONSTRAINT reports_resolution_audit CHECK (status IN ('open','reviewing') OR (resolved_by IS NOT NULL AND resolved_at IS NOT NULL))
);
-- Um utilizador não abre 2 denúncias ativas sobre o mesmo alvo.
CREATE UNIQUE INDEX reports_active_uq ON reports (reporter_id, target_type, target_id) WHERE status IN ('open','reviewing');
CREATE INDEX reports_queue_idx ON reports (status, created_at) WHERE status IN ('open','reviewing');
CREATE INDEX reports_target_idx ON reports (target_type, target_id);

CREATE TABLE notifications (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type       text NOT NULL,
  payload    jsonb NOT NULL DEFAULT '{}'::jsonb,
  read_at    timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT notifications_type_valid CHECK (type IN ('new_chapter','new_follower','comment_reply','work_approved','work_rejected','report_update','access_granted','system'))
);
CREATE INDEX notifications_user_idx   ON notifications (user_id, created_at DESC);
CREATE INDEX notifications_unread_idx ON notifications (user_id) WHERE read_at IS NULL;
