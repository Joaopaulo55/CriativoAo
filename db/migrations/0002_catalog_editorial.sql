-- 0002_catalog_editorial.sql
-- Formatos, géneros, tags, obras, volumes, capítulos, conteúdo (rascunho vs publicado), revisões, páginas.
-- NÃO EXECUTADO (ver 0001). Depende de 0001.

-- Formatos configuráveis. reading_mode decide qual leitor o frontend usa.
CREATE TABLE formats (
  id                smallint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug              text NOT NULL,
  name              text NOT NULL,
  reading_mode      text NOT NULL,
  authoring_enabled boolean NOT NULL DEFAULT false,   -- o CRAO só deixa criar obras em formatos com isto = true
  is_active         boolean NOT NULL DEFAULT true,
  sort_order        smallint NOT NULL DEFAULT 0,
  CONSTRAINT formats_slug_format CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  CONSTRAINT formats_mode_valid  CHECK (reading_mode IN ('text','vertical_scroll','paged_ltr','paged_rtl'))
);
CREATE UNIQUE INDEX formats_slug_uq ON formats (slug);

CREATE TABLE genres (
  id         integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug       text NOT NULL,
  name       text NOT NULL,
  sort_order smallint NOT NULL DEFAULT 0,
  is_active  boolean NOT NULL DEFAULT true,
  CONSTRAINT genres_slug_format CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
CREATE UNIQUE INDEX genres_slug_uq ON genres (slug);

CREATE TABLE tags (
  id         integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug       text NOT NULL,
  name       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT tags_slug_format CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  CONSTRAINT tags_name_len CHECK (char_length(name) BETWEEN 1 AND 40)
);
CREATE UNIQUE INDEX tags_slug_uq ON tags (slug);

-- ---------------------------------------------------------------------------
-- works
-- Dois eixos separados:
--   status          = ciclo de vida escolhido pelo autor/sistema (7 estados do enunciado)
--   approval_status = decisão de moderação
-- Visível no catálogo público <=> approval_status='approved' AND status IN ('published','hiatus','completed') AND deleted_at IS NULL
-- ---------------------------------------------------------------------------
CREATE TABLE works (
  id                        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id                 uuid NOT NULL REFERENCES author_profiles(user_id),
  format_id                 smallint NOT NULL REFERENCES formats(id),
  slug                      text NOT NULL,
  title                     text NOT NULL,
  subtitle                  text,
  synopsis                  text NOT NULL DEFAULT '',
  cover_asset_id            uuid REFERENCES assets(id) ON DELETE SET NULL,
  language                  text NOT NULL DEFAULT 'pt',
  status                    text NOT NULL DEFAULT 'draft',
  approval_status           text NOT NULL DEFAULT 'not_submitted',
  approved_by               uuid REFERENCES users(id),
  approved_at               timestamptz,
  rejection_reason          text,
  access_level              text NOT NULL DEFAULT 'free',   -- rótulo informativo; a regra real é por capítulo
  content_rating            text NOT NULL DEFAULT 'general',
  next_chapter_seq          integer NOT NULL DEFAULT 1,     -- gerador de chapters.seq (incrementar na mesma transação)
  first_published_at        timestamptz,
  last_chapter_published_at timestamptz,
  created_at                timestamptz NOT NULL DEFAULT now(),
  updated_at                timestamptz NOT NULL DEFAULT now(),
  deleted_at                timestamptz,
  CONSTRAINT works_slug_format     CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND char_length(slug) <= 120),
  CONSTRAINT works_title_len       CHECK (char_length(btrim(title)) BETWEEN 1 AND 150),
  CONSTRAINT works_subtitle_len    CHECK (subtitle IS NULL OR char_length(subtitle) <= 200),
  CONSTRAINT works_synopsis_len    CHECK (char_length(synopsis) <= 5000),
  CONSTRAINT works_language_format CHECK (language ~ '^[a-z]{2,3}(-[A-Z]{2})?$'),
  CONSTRAINT works_status_valid    CHECK (status IN ('draft','in_review','published','hiatus','completed','cancelled','archived')),
  CONSTRAINT works_approval_valid  CHECK (approval_status IN ('not_submitted','pending','approved','rejected')),
  CONSTRAINT works_access_valid    CHECK (access_level IN ('free','mixed','paid')),
  CONSTRAINT works_rating_valid    CHECK (content_rating IN ('general','teen','mature')),
  -- Coerência entre os dois eixos:
  CONSTRAINT works_review_consistency CHECK ((status = 'in_review') = (approval_status = 'pending')),
  CONSTRAINT works_public_requires_approval CHECK (status NOT IN ('published','hiatus','completed') OR approval_status = 'approved'),
  CONSTRAINT works_approved_audit CHECK (approval_status <> 'approved' OR (approved_by IS NOT NULL AND approved_at IS NOT NULL)),
  CONSTRAINT works_rejected_reason CHECK (approval_status <> 'rejected' OR (rejection_reason IS NOT NULL AND char_length(btrim(rejection_reason)) >= 5)),
  CONSTRAINT works_next_seq_valid CHECK (next_chapter_seq >= 1)
);
CREATE UNIQUE INDEX works_slug_uq ON works (slug);
CREATE INDEX works_author_idx ON works (author_id) WHERE deleted_at IS NULL;
CREATE INDEX works_catalog_idx ON works (format_id, last_chapter_published_at DESC NULLS LAST)
  WHERE deleted_at IS NULL AND approval_status = 'approved' AND status IN ('published','hiatus','completed');
CREATE INDEX works_review_queue_idx ON works (updated_at) WHERE approval_status = 'pending' AND deleted_at IS NULL;
-- Pesquisa de texto completo com configuração 'portuguese' (nativa, sem extensões).
CREATE INDEX works_fts_idx ON works USING gin (
  to_tsvector('portuguese', coalesce(title,'') || ' ' || coalesce(subtitle,'') || ' ' || coalesce(synopsis,''))
);
CREATE TRIGGER works_set_updated_at BEFORE UPDATE ON works FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE work_genres (
  work_id  uuid    NOT NULL REFERENCES works(id)  ON DELETE CASCADE,
  genre_id integer NOT NULL REFERENCES genres(id),
  PRIMARY KEY (work_id, genre_id)
);
CREATE INDEX work_genres_genre_idx ON work_genres (genre_id, work_id);

CREATE TABLE work_tags (
  work_id uuid    NOT NULL REFERENCES works(id) ON DELETE CASCADE,
  tag_id  integer NOT NULL REFERENCES tags(id),
  PRIMARY KEY (work_id, tag_id)
);
CREATE INDEX work_tags_tag_idx ON work_tags (tag_id, work_id);

-- ---------------------------------------------------------------------------
-- volumes (volume / temporada / arco). A ordem (position) é mantida pela aplicação
-- em densidade 0..n-1 por obra; reordenar reescreve as posições numa transação.
-- Sem UNIQUE em position de propósito: permite reordenar sem constraints diferidas
-- e permite soft-delete sem "prender" posições. Desempate por criação.
-- ---------------------------------------------------------------------------
CREATE TABLE volumes (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  work_id    uuid NOT NULL REFERENCES works(id) ON DELETE CASCADE,
  kind       text NOT NULL DEFAULT 'volume',
  title      text NOT NULL,
  position   integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT volumes_kind_valid  CHECK (kind IN ('volume','season','arc')),
  CONSTRAINT volumes_title_len   CHECK (char_length(btrim(title)) BETWEEN 1 AND 150),
  CONSTRAINT volumes_position_ok CHECK (position >= 0)
);
CREATE INDEX volumes_work_order_idx ON volumes (work_id, position, created_at);
CREATE TRIGGER volumes_set_updated_at BEFORE UPDATE ON volumes FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- chapters
--   seq          : identificador estável por obra (usado em URLs), nunca reutilizado
--   position     : ordem de leitura (reordenável)
--   number_label : numeração livre mostrada ao leitor ("Prólogo", "12.5", "Agradecimentos")
-- ---------------------------------------------------------------------------
CREATE TABLE chapters (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  work_id            uuid NOT NULL REFERENCES works(id) ON DELETE CASCADE,
  volume_id          uuid REFERENCES volumes(id) ON DELETE SET NULL,
  seq                integer NOT NULL,
  position           integer NOT NULL,
  number_label       text,
  title              text NOT NULL,
  teaser             text,                               -- excerto escrito pelo autor, único texto público de capítulos bloqueados
  status             text NOT NULL DEFAULT 'draft',
  publish_at         timestamptz,
  published_at       timestamptz,
  access_type        text NOT NULL DEFAULT 'free',
  early_access_until timestamptz,
  price_coins        integer,
  word_count         integer NOT NULL DEFAULT 0,
  reading_minutes    smallint NOT NULL DEFAULT 0,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  deleted_at         timestamptz,
  CONSTRAINT chapters_seq_positive   CHECK (seq > 0),
  CONSTRAINT chapters_position_ok    CHECK (position >= 0),
  CONSTRAINT chapters_label_len      CHECK (number_label IS NULL OR char_length(number_label) <= 40),
  CONSTRAINT chapters_title_len      CHECK (char_length(btrim(title)) BETWEEN 1 AND 200),
  CONSTRAINT chapters_teaser_len     CHECK (teaser IS NULL OR char_length(teaser) <= 500),
  CONSTRAINT chapters_status_valid   CHECK (status IN ('draft','scheduled','published','unpublished')),
  CONSTRAINT chapters_access_valid   CHECK (access_type IN ('free','exclusive','locked','early_access')),
  CONSTRAINT chapters_scheduled_has_date CHECK (status <> 'scheduled' OR publish_at IS NOT NULL),
  CONSTRAINT chapters_published_has_date CHECK (status <> 'published' OR published_at IS NOT NULL),
  CONSTRAINT chapters_early_has_date CHECK (access_type <> 'early_access' OR early_access_until IS NOT NULL),
  CONSTRAINT chapters_price_valid    CHECK (price_coins IS NULL OR price_coins >= 0),
  CONSTRAINT chapters_counts_valid   CHECK (word_count >= 0 AND reading_minutes >= 0)
);
CREATE UNIQUE INDEX chapters_work_seq_uq ON chapters (work_id, seq);
CREATE INDEX chapters_work_order_idx ON chapters (work_id, position, seq) WHERE deleted_at IS NULL;
CREATE INDEX chapters_published_idx  ON chapters (work_id, published_at DESC) WHERE status = 'published' AND deleted_at IS NULL;
CREATE INDEX chapters_scheduled_idx  ON chapters (publish_at) WHERE status = 'scheduled' AND deleted_at IS NULL;
CREATE INDEX chapters_volume_idx     ON chapters (volume_id) WHERE volume_id IS NOT NULL;
CREATE TRIGGER chapters_set_updated_at BEFORE UPDATE ON chapters FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- chapter_content: separa RASCUNHO (autosave) de PUBLICADO (o que os leitores veem).
-- Autosave nunca altera o texto público; "Publicar" copia draft -> published.
-- doc = JSON do editor (TipTap/ProseMirror) validado por esquema no backend.
-- NÃO se guarda HTML: o HTML é gerado no servidor a partir do JSON com lista branca de nós/marcas.
-- Imagens são referenciadas por assetId (nunca por URL) e resolvidas por URL assinada no momento da leitura.
-- revision = controlo de concorrência otimista (UPDATE ... WHERE revision = :esperada).
-- ---------------------------------------------------------------------------
CREATE TABLE chapter_content (
  chapter_id         uuid NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  state              text NOT NULL,
  doc                jsonb NOT NULL,
  doc_schema_version smallint NOT NULL DEFAULT 1,
  revision           integer NOT NULL DEFAULT 1,
  saved_by           uuid REFERENCES users(id),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (chapter_id, state),
  CONSTRAINT chapter_content_state_valid CHECK (state IN ('draft','published')),
  CONSTRAINT chapter_content_doc_object  CHECK (jsonb_typeof(doc) = 'object'),
  CONSTRAINT chapter_content_revision_ok CHECK (revision >= 1)
);

-- Histórico para "evitar perda de conteúdo": snapshot ao publicar e periodicamente.
CREATE TABLE chapter_revisions (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  chapter_id uuid NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  doc        jsonb NOT NULL,
  reason     text NOT NULL,
  created_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chapter_revisions_reason_valid CHECK (reason IN ('publish','manual','periodic','import'))
);
CREATE INDEX chapter_revisions_chapter_idx ON chapter_revisions (chapter_id, created_at DESC);

-- Imagens usadas dentro do texto (para deteção de órfãos). Mantida pela aplicação ao gravar o doc.
CREATE TABLE chapter_assets (
  chapter_id uuid NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  asset_id   uuid NOT NULL REFERENCES assets(id),
  PRIMARY KEY (chapter_id, asset_id)
);
CREATE INDEX chapter_assets_asset_idx ON chapter_assets (asset_id);

-- PREPARADO, NÃO USADO NA v1: páginas de Webtoon/Mangá/Comics (sequência de imagens).
CREATE TABLE chapter_pages (
  chapter_id uuid    NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  position   integer NOT NULL,
  asset_id   uuid    NOT NULL REFERENCES assets(id),
  PRIMARY KEY (chapter_id, position),
  CONSTRAINT chapter_pages_position_ok CHECK (position >= 0)
);

-- FKs adiadas de assets (tabelas só agora existem).
ALTER TABLE assets
  ADD CONSTRAINT assets_work_fk    FOREIGN KEY (work_id)    REFERENCES works(id)    ON DELETE SET NULL,
  ADD CONSTRAINT assets_chapter_fk FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE SET NULL;

CREATE TRIGGER chapter_content_set_updated_at BEFORE UPDATE ON chapter_content FOR EACH ROW EXECUTE FUNCTION set_updated_at();
