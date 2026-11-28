-- verify.sql — testa as regras de integridade do esquema. Não deixa dados: termina em ROLLBACK.
-- Executar DEPOIS de aplicar 0001..0005 e o seed:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/verify.sql
-- Esperado: uma linha "NOTICE:  OK  ..." por regra e, no fim, "NOTICE:  TODAS AS VERIFICAÇÕES PASSARAM".
-- Se uma regra NÃO bloquear o que devia, o script falha com EXCEPTION (exit code != 0).
-- ESTE FICHEIRO AINDA NÃO FOI EXECUTADO (sem PostgreSQL no ambiente de desenho).
BEGIN;

CREATE FUNCTION pg_temp.expect_blocked(stmt text, label text) RETURNS void LANGUAGE plpgsql AS $f$
BEGIN
  EXECUTE stmt;
  RAISE EXCEPTION 'FALHOU: a regra não bloqueou -> %', label;
EXCEPTION
  WHEN integrity_constraint_violation THEN
    RAISE NOTICE 'OK  bloqueado: %', label;
END $f$;

CREATE FUNCTION pg_temp.expect_allowed(stmt text, label text) RETURNS void LANGUAGE plpgsql AS $f$
BEGIN
  EXECUTE stmt;
  RAISE NOTICE 'OK  permitido: %', label;
END $f$;

DO $$
DECLARE
  u_author uuid := gen_random_uuid();
  u_reader uuid := gen_random_uuid();
  w uuid := gen_random_uuid();
  c uuid := gen_random_uuid();
  fmt smallint;
  rep text := 'x';
BEGIN
  SELECT id INTO fmt FROM formats WHERE slug = 'web-novel';
  IF fmt IS NULL THEN RAISE EXCEPTION 'Seed em falta: corre db/seeds/0001_reference_data.sql primeiro'; END IF;

  INSERT INTO users (id, email, username) VALUES (u_author, 'autor@example.test', 'autor_teste');
  INSERT INTO users (id, email, username) VALUES (u_reader, 'leitor@example.test', 'leitor_teste');
  INSERT INTO author_profiles (user_id) VALUES (u_author);
  INSERT INTO works (id, author_id, format_id, slug, title) VALUES (w, u_author, fmt, 'obra-teste', 'Obra de teste');
  INSERT INTO chapters (id, work_id, seq, position, title) VALUES (c, w, 1, 0, 'Cap 1');

  -- utilizadores
  PERFORM pg_temp.expect_blocked($q$INSERT INTO users (email, username) VALUES ('a@example.test','MAIUSCULAS')$q$, 'username com maiúsculas');
  PERFORM pg_temp.expect_blocked($q$INSERT INTO users (username) VALUES ('sem_email')$q$, 'conta nova sem email e sem legacy_id');
  PERFORM pg_temp.expect_allowed($q$INSERT INTO users (username, legacy_id) VALUES ('legado_1', 1)$q$, 'conta migrada do legado sem email');
  PERFORM pg_temp.expect_blocked($q$INSERT INTO users (email, username) VALUES ('AUTOR@example.test','outro_nome')$q$, 'email duplicado (case-insensitive)');
  PERFORM pg_temp.expect_blocked($q$INSERT INTO users (email, username, password_hash) VALUES ('b@example.test','b_user','hash')$q$, 'password_hash sem password_algo');
  PERFORM pg_temp.expect_blocked(format($q$INSERT INTO sessions (user_id, token_hash, expires_at) VALUES (%L, '\x00', now() + interval '1 day')$q$, u_reader), 'token_hash com tamanho errado');

  -- obras: coerência estado x aprovação
  PERFORM pg_temp.expect_blocked(format($q$UPDATE works SET status='published' WHERE id=%L$q$, w), 'publicar obra sem aprovação');
  PERFORM pg_temp.expect_blocked(format($q$UPDATE works SET status='in_review' WHERE id=%L$q$, w), 'in_review sem approval_status=pending');
  PERFORM pg_temp.expect_blocked(format($q$UPDATE works SET approval_status='approved' WHERE id=%L$q$, w), 'aprovar sem approved_by/approved_at');
  PERFORM pg_temp.expect_blocked(format($q$UPDATE works SET status='draft', approval_status='rejected' WHERE id=%L$q$, w), 'rejeitar sem motivo');
  PERFORM pg_temp.expect_allowed(format($q$UPDATE works SET status='published', approval_status='approved', approved_by=%L, approved_at=now() WHERE id=%L$q$, u_author, w), 'publicar obra aprovada (com auditoria)');

  -- capítulos
  PERFORM pg_temp.expect_blocked(format($q$INSERT INTO chapters (work_id, seq, position, title) VALUES (%L, 1, 1, 'dup')$q$, w), 'seq duplicado na mesma obra');
  PERFORM pg_temp.expect_blocked(format($q$INSERT INTO chapters (work_id, seq, position, title, status) VALUES (%L, 2, 1, 'x', 'scheduled')$q$, w), 'agendado sem publish_at');
  PERFORM pg_temp.expect_blocked(format($q$INSERT INTO chapters (work_id, seq, position, title, access_type) VALUES (%L, 3, 2, 'x', 'early_access')$q$, w), 'acesso antecipado sem data');
  PERFORM pg_temp.expect_blocked(format($q$INSERT INTO chapters (work_id, seq, position, title, status) VALUES (%L, 4, 3, 'x', 'published')$q$, w), 'publicado sem published_at');
  PERFORM pg_temp.expect_blocked(format($q$INSERT INTO chapter_content (chapter_id, state, doc) VALUES (%L, 'draft', '[]'::jsonb)$q$, c), 'doc do editor que não é objeto JSON');
  PERFORM pg_temp.expect_allowed(format($q$INSERT INTO chapter_content (chapter_id, state, doc) VALUES (%L, 'draft', '{"type":"doc","content":[]}'::jsonb)$q$, c), 'rascunho com doc válido');

  -- avaliações, seguidores
  PERFORM pg_temp.expect_blocked(format($q$INSERT INTO ratings (user_id, work_id, stars) VALUES (%L, %L, 6)$q$, u_reader, w), 'avaliação 6 estrelas');
  PERFORM pg_temp.expect_allowed(format($q$INSERT INTO ratings (user_id, work_id, stars) VALUES (%L, %L, 4)$q$, u_reader, w), 'primeira avaliação');
  PERFORM pg_temp.expect_blocked(format($q$INSERT INTO ratings (user_id, work_id, stars) VALUES (%L, %L, 5)$q$, u_reader, w), 'segunda avaliação do mesmo leitor (multiplicar)');
  PERFORM pg_temp.expect_allowed(format($q$UPDATE ratings SET stars = 5 WHERE user_id=%L AND work_id=%L$q$, u_reader, w), 'atualizar a própria avaliação');
  PERFORM pg_temp.expect_blocked(format($q$INSERT INTO follows (follower_id, author_id) VALUES (%L, %L)$q$, u_author, u_author), 'seguir a si próprio');
  PERFORM pg_temp.expect_blocked(format($q$INSERT INTO follows (follower_id, author_id) VALUES (%L, %L)$q$, u_author, u_reader), 'seguir quem não é escritor');
  PERFORM pg_temp.expect_allowed(format($q$INSERT INTO follows (follower_id, author_id) VALUES (%L, %L)$q$, u_reader, u_author), 'seguir um escritor');

  -- comentários, denúncias
  PERFORM pg_temp.expect_blocked(format($q$INSERT INTO comments (work_id, chapter_id, user_id, body) VALUES (%L, %L, %L, '   ')$q$, w, c, u_reader), 'comentário vazio');
  PERFORM pg_temp.expect_allowed(format($q$INSERT INTO reports (reporter_id, target_type, target_id, reason) VALUES (%L, 'work', %L, 'spam')$q$, u_reader, w), 'primeira denúncia');
  PERFORM pg_temp.expect_blocked(format($q$INSERT INTO reports (reporter_id, target_type, target_id, reason) VALUES (%L, 'work', %L, 'abuse')$q$, u_reader, w), 'denúncia ativa duplicada');

  -- controlo de acesso (entitlements)
  PERFORM pg_temp.expect_blocked(format($q$INSERT INTO chapter_access (user_id, chapter_id, source) VALUES (%L, %L, 'admin_grant')$q$, u_reader, c), 'admin_grant sem quem concedeu e sem motivo');
  PERFORM pg_temp.expect_blocked(format($q$INSERT INTO chapter_access (user_id, chapter_id, source, granted_by, reason) VALUES (%L, %L, 'admin_grant', %L, 'ok')$q$, u_reader, c, u_author), 'admin_grant com motivo curto demais');
  PERFORM pg_temp.expect_allowed(format($q$INSERT INTO chapter_access (user_id, chapter_id, source, granted_by, reason) VALUES (%L, %L, 'admin_grant', %L, 'Leitor beta convidado pelo autor')$q$, u_reader, c, u_author), 'admin_grant completo');
  PERFORM pg_temp.expect_blocked(format($q$INSERT INTO chapter_access (user_id, chapter_id, source, granted_by, reason) VALUES (%L, %L, 'admin_grant', %L, 'segundo direito ativo')$q$, u_reader, c, u_author), 'dois direitos ativos para o mesmo (utilizador, capítulo)');
  PERFORM pg_temp.expect_blocked(format($q$UPDATE chapter_access SET revoked_at = now() WHERE user_id=%L AND chapter_id=%L$q$, u_reader, c), 'revogar sem motivo');
  PERFORM pg_temp.expect_allowed(format($q$UPDATE chapter_access SET revoked_at = now(), revoked_by=%L, revoke_reason='fim do período beta' WHERE user_id=%L AND chapter_id=%L$q$, u_author, u_reader, c), 'revogar com motivo');
  PERFORM pg_temp.expect_allowed(format($q$INSERT INTO chapter_access (user_id, chapter_id, source, granted_by, reason) VALUES (%L, %L, 'admin_grant', %L, 'nova concessão após revogação')$q$, u_reader, c, u_author), 'nova concessão depois de revogar');
  PERFORM pg_temp.expect_blocked(format($q$INSERT INTO chapter_access (user_id, chapter_id, source) VALUES (%L, %L, 'purchase')$q$, u_author, c), 'acesso por compra sem purchase_id');

  -- monetização (estrutura): garantias mínimas
  PERFORM pg_temp.expect_blocked(format($q$INSERT INTO wallets (user_id, balance) VALUES (%L, -1)$q$, u_reader), 'saldo negativo');
  PERFORM pg_temp.expect_blocked(format($q$INSERT INTO wallet_ledger (user_id, delta, balance_after, reason, created_by) VALUES (%L, 10, 10, 'admin_adjustment', %L)$q$, u_reader, u_author), 'ajuste admin sem nota');
  PERFORM pg_temp.expect_blocked($q$INSERT INTO payment_transactions (purchase_id, provider, provider_ref, amount_minor, currency) VALUES (gen_random_uuid(), 'x', 'r', 1, 'AOA')$q$, 'transação de pagamento sem compra existente (FK)');

  -- assets
  PERFORM pg_temp.expect_blocked(format($q$INSERT INTO assets (owner_id, purpose, visibility, bucket, object_key, mime_type, byte_size) VALUES (%L, 'chapter_image', 'public', 'b', 'k1', 'image/png', 10)$q$, u_author), 'imagem de capítulo pública');
  PERFORM pg_temp.expect_blocked(format($q$INSERT INTO assets (owner_id, purpose, visibility, bucket, object_key, mime_type, byte_size) VALUES (%L, 'cover', 'public', 'b', 'k2', 'image/svg+xml', 10)$q$, u_author), 'SVG como capa');
  PERFORM pg_temp.expect_blocked(format($q$INSERT INTO assets (owner_id, purpose, visibility, bucket, object_key, mime_type, byte_size) VALUES (%L, 'cover', 'public', 'b', 'k3', 'image/png', 99999999)$q$, u_author), 'ficheiro acima de 15 MB');
  PERFORM pg_temp.expect_allowed(format($q$INSERT INTO assets (owner_id, purpose, visibility, bucket, object_key, mime_type, byte_size) VALUES (%L, 'chapter_image', 'private', 'b', 'k4', 'image/webp', 1000)$q$, u_author), 'imagem de capítulo privada');

  -- estatísticas e auditoria
  PERFORM pg_temp.expect_blocked(format($q$INSERT INTO work_stats (work_id, rating_count, rating_sum) VALUES (%L, 2, 11)$q$, w), 'soma de estrelas impossível (11 com 2 votos)');
  PERFORM pg_temp.expect_blocked($q$INSERT INTO admin_logs (action) VALUES ('AcçãoInválida')$q$, 'ação de auditoria com formato inválido');
  PERFORM pg_temp.expect_allowed(format($q$INSERT INTO admin_logs (actor_id, action, target_type, target_id, reason) VALUES (%L, 'access.grant', 'chapter', %L, 'teste')$q$, u_author, c), 'registo administrativo válido');

  RAISE NOTICE 'TODAS AS VERIFICAÇÕES PASSARAM';
END $$;

ROLLBACK;
