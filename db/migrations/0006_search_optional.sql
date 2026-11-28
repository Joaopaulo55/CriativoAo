-- 0006_search_optional.sql — OPCIONAL. Não bloqueia o resto do esquema.
-- Antes de aplicar, confirmar que a Aiven disponibiliza as extensões (não verificado aqui):
--   SELECT name FROM pg_available_extensions WHERE name IN ('pg_trgm','unaccent');
-- Se faltar alguma, a pesquisa continua a funcionar só com o índice FTS 'portuguese' de 0002.

CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;

-- Pesquisa tolerante a gralhas (similarity / ILIKE '%x%') por título e por autor/utilizador.
CREATE INDEX works_title_trgm_idx ON works USING gin (title gin_trgm_ops) WHERE deleted_at IS NULL;
CREATE INDEX users_username_trgm_idx ON users USING gin (username gin_trgm_ops);
CREATE INDEX user_profiles_name_trgm_idx ON user_profiles USING gin (display_name gin_trgm_ops);
-- unaccent() NÃO é IMMUTABLE, por isso não entra em índices de expressão: usa-se só em consultas
-- (ex.: WHERE unaccent(lower(title)) ILIKE unaccent('%criacao%')) como refinamento sobre o índice trigram.
