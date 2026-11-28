import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPgConfig, wrapPool } from '../src/lib/db.ts';

const base = { url: 'postgres://u:p%40ss@h:5432/db', caCertPath: undefined, poolMax: 7, statementTimeoutMs: 5000 };

test('buildPgConfig: sem sslmode => sem TLS (desenvolvimento)', () => {
  const c = buildPgConfig(base); assert.equal(c.ssl, undefined); assert.equal(c.max, 7); assert.equal(c.statement_timeout, 5000);
});
test('buildPgConfig: sslmode=require => TLS COM verificação, sslmode removido do URL, CA lido do ficheiro', () => {
  const c = buildPgConfig({ ...base, url: base.url + '?sslmode=require&connect_timeout=5', caCertPath: '/x/ca.pem' }, (p) => `CA(${p})`);
  assert.deepEqual(c.ssl, { rejectUnauthorized: true, ca: 'CA(/x/ca.pem)' });
  assert.ok(!c.connectionString.includes('sslmode')); assert.ok(c.connectionString.includes('connect_timeout=5'));
  assert.ok(c.connectionString.includes('p%40ss'), 'password com caracteres especiais mantém-se codificada');
});
test('buildPgConfig: sslmode=disable => sem TLS', () => { assert.equal(buildPgConfig({ ...base, url: base.url + '?sslmode=disable' }).ssl, undefined); });

function fakePool(opts: { failRollback?: boolean } = {}) {
  const log: string[] = []; let released: unknown = 'não libertado';
  const client = {
    async query(t: string) { log.push(t); if (t === 'ROLLBACK' && opts.failRollback) throw new Error('rollback falhou'); return { rows: [], rowCount: 0 }; },
    release(e?: unknown) { released = e ?? 'ok'; },
  };
  return { pool: { query: async () => ({ rows: [], rowCount: 0 }), connect: async () => client, end: async () => {} }, log, released: () => released };
}
test('tx: BEGIN, COMMIT e liberta a ligação', async () => {
  const f = fakePool(); const db = wrapPool(f.pool);
  const v = await db.tx(async (q) => { await q.query('SELECT 1'); return 42; });
  assert.equal(v, 42); assert.deepEqual(f.log, ['BEGIN', 'SELECT 1', 'COMMIT']); assert.equal(f.released(), 'ok');
});
test('tx: erro => ROLLBACK, propaga o erro original e não faz COMMIT', async () => {
  const f = fakePool(); const db = wrapPool(f.pool);
  await assert.rejects(() => db.tx(async () => { throw new Error('boom'); }), /boom/);
  assert.deepEqual(f.log, ['BEGIN', 'ROLLBACK']);
});
test('tx: se o ROLLBACK falhar, a ligação é descartada (release com erro)', async () => {
  const f = fakePool({ failRollback: true }); const db = wrapPool(f.pool);
  await assert.rejects(() => db.tx(async () => { throw new Error('boom'); }), /boom/);
  assert.ok(f.released() instanceof Error);
});
