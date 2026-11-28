// Testes de integração com PostgreSQL REAL. Só correm com TEST_DATABASE_URL definida.
// ⚠ DESTRUTIVOS: apagam e recriam o schema "public". Por segurança exigem:
//   1) o nome da base de dados terminar em "_test";  2) ALLOW_DESTRUCTIVE_TESTS=yes.
// Uso (ver db/README.md para subir um Postgres local com Docker):
//   TEST_DATABASE_URL=postgres://postgres:dev@localhost:5433/criativoao_test ALLOW_DESTRUCTIVE_TESTS=yes npm test
// NÃO FORAM EXECUTADOS na ETAPA 3 (sem PostgreSQL no ambiente de desenvolvimento).
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadDbConfig } from '../../src/lib/config.ts';
import { createDb } from '../../src/lib/db.ts';
import type { Db } from '../../src/lib/db.ts';
import { migrateUp, runSeeds } from '../../src/lib/migrator.ts';
import { createAuthRepo } from '../../src/modules/auth/auth.repo.ts';
import { createAuthService } from '../../src/modules/auth/auth.service.ts';
import { createUploadsRepo } from '../../src/modules/uploads/uploads.repo.ts';
import { parseRegister } from '../../src/modules/auth/auth.validate.ts';
import { AppError } from '../../src/lib/errors.ts';
import { createFakeHasher } from '../helpers/fake-auth.ts';

const url = process.env['TEST_DATABASE_URL'];
const root = fileURLToPath(new URL('../../../../', import.meta.url));
const skip = !url ? 'defina TEST_DATABASE_URL (base de dados dedicada, nome terminado em _test)' : false;

describe('PostgreSQL real', { skip }, () => {
  let db: Db;
  before(async () => {
    const dbName = new URL(url!).pathname.replace(/^\//, '');
    if (!dbName.endsWith('_test') || process.env['ALLOW_DESTRUCTIVE_TESTS'] !== 'yes') {
      throw new Error(`Recusado: estes testes APAGAM o schema public. Exigem nome de BD terminado em _test (recebido "${dbName}") e ALLOW_DESTRUCTIVE_TESTS=yes.`);
    }
    db = await createDb(loadDbConfig({ DATABASE_URL: url, NODE_ENV: 'test' }));
    await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  });
  after(async () => { if (db) await db.close(); });

  test('duas execuções concorrentes das migrações não colidem (lock consultivo) e deixam 5 registos', async () => {
    const dir = `${root}db/migrations`;
    const [a, b] = await Promise.all([migrateUp(db, dir), migrateUp(db, dir)]);
    assert.equal(a.applied.length + b.applied.length, 5, 'cada migração aplicada exatamente 1 vez no total (a outra execução vê-a como já aplicada)');
    assert.equal(a.skipped.length + b.skipped.length, 5);
    const r = await db.query<{ n: string }>('SELECT count(*)::text AS n FROM schema_migrations'); assert.equal(r.rows[0]!.n, '5');
    assert.equal((await migrateUp(db, dir)).applied.length, 0, 'idempotente');
  });

  test('seeds: 4 papéis, 14 permissões, 12 formatos, géneros; re-executar não duplica', async () => {
    await runSeeds(db, `${root}db/seeds`); await runSeeds(db, `${root}db/seeds`);
    const c = async (t: string) => Number((await db.query<{ n: string }>(`SELECT count(*)::text AS n FROM ${t}`)).rows[0]!.n);
    assert.deepEqual([await c('roles'), await c('permissions'), await c('formats'), await c('genres')], [4, 14, 12, 15]);
    assert.equal(await c("role_permissions WHERE role_key = 'admin'"), 14);
  });

  test('43 tabelas de domínio + schema_migrations', async () => {
    const r = await db.query<{ n: string }>("SELECT count(*)::text AS n FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'");
    assert.equal(r.rows[0]!.n, '44');
  });

  test('db/verify.sql: as 45 regras de integridade bloqueiam/permitem o esperado (rejeita se alguma falhar)', async () => {
    await db.query(readFileSync(`${root}db/verify.sql`, 'utf8'));
    const left = await db.query<{ n: string }>('SELECT count(*)::text AS n FROM users'); assert.equal(left.rows[0]!.n, '0', 'verify.sql termina em ROLLBACK');
  });

  test('auth (SQL real): registo leitor/escritor, papéis, conflitos com o campo certo, sessões, permissões de admin', async () => {
    const repo = createAuthRepo(db); const hasher = createFakeHasher();
    const auth = createAuthService({ repo, hasher, session: { ttlDays: 30, idleTtlDays: 14 }, passwordMinLength: 10 });
    const cli = { client: 'web' as const, userAgent: 'UA', ip: '203.0.113.9' };
    const reg = (o: object) => parseRegister({ email: 'ana@x.ao', username: 'ana_silva', displayName: 'Ana', password: 'Frase-Longa-Segura-1', accountType: 'reader', ...o });
    const r = await auth.register(reg({}), cli); const w = await auth.register(reg({ email: 'wr@x.ao', username: 'escritor_1', accountType: 'author' }), cli);
    const roles = async (id: string) => (await db.query<{ role_key: string }>('SELECT role_key FROM user_roles WHERE user_id = $1 ORDER BY 1', [id])).rows.map((x) => x.role_key);
    assert.deepEqual(await roles(r.userId), ['reader']); assert.deepEqual(await roles(w.userId), ['author', 'reader']);
    assert.equal((await db.query('SELECT 1 FROM author_profiles WHERE user_id = $1', [w.userId])).rowCount, 1);
    assert.equal((await db.query('SELECT 1 FROM author_profiles WHERE user_id = $1', [r.userId])).rowCount, 0);
    const dup = (o: object) => auth.register(reg(o), cli).catch((e) => e as AppError);
    assert.equal(((await dup({ email: 'outro@x.ao' })) as AppError).details && (((await dup({ email: 'outro@x.ao' })) as AppError).details as { field: string }).field, 'username');
    assert.equal((((await dup({ username: 'outro_nome', email: 'ANA@x.ao' })) as AppError).details as { field: string }).field, 'email');
    const me = await auth.login({ identifier: 'ana@x.ao', password: 'Frase-Longa-Segura-1' }, cli); const p = await auth.authenticate(me.session.token);
    assert.equal(p?.username, 'ana_silva'); assert.deepEqual(p?.roles, ['reader']); assert.equal(p?.permissions.size, 0);
    await auth.logout(p!.sessionId); assert.equal(await auth.authenticate(me.session.token), null);
    await db.query("INSERT INTO user_roles (user_id, role_key) VALUES ($1, 'admin')", [r.userId]);
    const again = await auth.login({ identifier: 'ana_silva', password: 'Frase-Longa-Segura-1' }, cli); const pa = await auth.authenticate(again.session.token);
    assert.equal(pa?.permissions.size, 14); assert.ok(pa?.permissions.has('access.grant'));
    assert.equal(await auth.logoutAll(r.userId), 1);
  });

  test('uploads (SQL real): dono de obra/capítulo e inserção de assets respeitando os CHECK da BD', async () => {
    const repo = createUploadsRepo(db);
    const u = (await db.query<{ id: string }>("SELECT user_id AS id FROM author_profiles LIMIT 1")).rows[0]!.id;
    const fmt = (await db.query<{ id: number }>("SELECT id FROM formats WHERE slug = 'web-novel'")).rows[0]!.id;
    const w = (await db.query<{ id: string }>("INSERT INTO works (author_id, format_id, slug, title) VALUES ($1, $2, 'obra-int', 'Obra') RETURNING id", [u, fmt])).rows[0]!.id;
    const c = (await db.query<{ id: string }>("INSERT INTO chapters (work_id, seq, position, title) VALUES ($1, 1, 0, 'Cap') RETURNING id", [w])).rows[0]!.id;
    assert.deepEqual(await repo.getWorkOwner(w), { authorId: u }); assert.deepEqual(await repo.getChapterOwner(c), { workId: w, authorId: u });
    assert.equal(await repo.getWorkOwner('ffffffff-ffff-4fff-8fff-ffffffffffff'), null);
    const base = { id: '11111111-1111-4111-8111-111111111111', ownerId: u, purpose: 'chapter_image' as const, visibility: 'private' as const, bucket: 'b', objectKey: 'works/x.webp', mimeType: 'image/webp' as const, byteSize: 10, width: 1, height: 1, sha256: Buffer.alloc(32), altText: null, workId: w, chapterId: c };
    await repo.insertAsset(base);
    await assert.rejects(() => repo.insertAsset({ ...base, id: '22222222-2222-4222-8222-222222222222', objectKey: 'works/y.webp', visibility: 'public' }), (e: unknown) => (e as { code?: string }).code === '23514');
  });
});
