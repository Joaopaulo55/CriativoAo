import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { discoverMigrations, planMigrations, migrateUp, migrationStatus, MigrationError } from '../src/lib/migrator.ts';
import { createFakeDb } from './helpers/fake-db.ts';

const mk = (files: Record<string, string>) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'mig-'));
  for (const [n, c] of Object.entries(files)) writeFileSync(path.join(dir, n), c);
  return dir;
};
const three = { '0001_a.sql': 'CREATE TABLE a(x int);', '0002_b.sql': 'CREATE TABLE b(x int);', '0003_c.sql': 'CREATE TABLE c(x int);' };

test('descobre ficheiros por ordem, ignora nomes inválidos, normaliza CRLF no checksum', () => {
  const dir = mk({ '0002_b.sql': 'B', '0001_a.sql': 'A\r\nA', 'readme.md': 'x', '1_mau.sql': 'x', '0003_extra_optional.sql': 'O' });
  const m = discoverMigrations(dir);
  assert.deepEqual(m.map((x) => x.file), ['0001_a.sql', '0002_b.sql', '0003_extra_optional.sql']);
  assert.equal(m[2]!.optional, true); assert.equal(m[0]!.optional, false);
  const lf = mk({ '0001_a.sql': 'A\nA' });
  assert.equal(discoverMigrations(lf)[0]!.checksum, m[0]!.checksum);
});

test('aplica por ordem, regista checksums e é idempotente na 2.ª execução', async () => {
  const dir = mk(three); const db = createFakeDb();
  const r1 = await migrateUp(db, dir);
  assert.deepEqual(r1.applied, ['0001_a.sql', '0002_b.sql', '0003_c.sql']);
  assert.deepEqual(db.applied.map((a) => a.version), ['0001', '0002', '0003']);
  assert.ok(db.executed[0]!.includes('CREATE TABLE a'));
  const before = db.executed.length;
  const r2 = await migrateUp(db, dir);
  assert.deepEqual(r2.applied, []); assert.equal(db.executed.length, before);
});

test('migração alterada depois de aplicada: recusa tudo e não executa nada', async () => {
  const dir = mk(three); const db = createFakeDb(); await migrateUp(db, dir);
  writeFileSync(path.join(dir, '0002_b.sql'), 'CREATE TABLE b(x int, y int);');
  writeFileSync(path.join(dir, '0004_d.sql'), 'CREATE TABLE d(x int);');
  const before = db.executed.length;
  await assert.rejects(() => migrateUp(db, dir), (e: unknown) => e instanceof MigrationError && e.problems[0]!.includes('ALTERADA'));
  assert.equal(db.executed.length, before); assert.equal(db.applied.length, 3);
});

test('ficheiro de migração aplicada desapareceu: erro', async () => {
  const dir = mk(three); const db = createFakeDb(); await migrateUp(db, dir);
  const dir2 = mk({ '0001_a.sql': three['0001_a.sql'], '0003_c.sql': three['0003_c.sql'] });
  await assert.rejects(() => migrateUp(db, dir2), (e: unknown) => e instanceof MigrationError && e.problems.some((p) => p.includes('não existe em disco')));
});

test('lacuna: migração anterior por aplicar com uma posterior já aplicada', () => {
  const dir = mk(three); const av = discoverMigrations(dir);
  const plan = planMigrations(av, [{ version: '0001', name: 'a', checksum: av[0]!.checksum }, { version: '0003', name: 'c', checksum: av[2]!.checksum }]);
  assert.ok(plan.problems.some((p) => p.includes('lacuna') && p.includes('0002_b.sql')));
});

test('versão duplicada em disco é detetada', () => {
  const dir = mk({ '0001_a.sql': 'A', '0001_b.sql': 'B' });
  assert.ok(planMigrations(discoverMigrations(dir), []).problems.some((p) => p.includes('duplicada')));
});

test('falha a meio: a migração falhada faz rollback; as anteriores ficam aplicadas', async () => {
  const dir = mk({ '0001_a.sql': 'CREATE TABLE a(x int);', '0002_b.sql': 'FAIL_ME', '0003_c.sql': 'CREATE TABLE c(x int);' });
  const db = createFakeDb();
  await assert.rejects(() => migrateUp(db, dir), /falha simulada/);
  assert.deepEqual(db.applied.map((a) => a.version), ['0001']);
  assert.ok(!db.executed.some((e) => e.includes('CREATE TABLE c')), 'a 0003 não pode correr depois de a 0002 falhar');
  const s = await migrationStatus(db, dir); assert.deepEqual(s.pending.map((p) => p.version), ['0002', '0003']);
});

test('dry-run não executa nem regista nada', async () => {
  const dir = mk(three); const db = createFakeDb();
  const r = await migrateUp(db, dir, { dryRun: true });
  assert.deepEqual(r.pending, ['0001_a.sql', '0002_b.sql', '0003_c.sql']); assert.deepEqual(db.applied, []); assert.deepEqual(db.executed, []);
});

test('migrações "optional" só correm com withOptional e não contam como lacuna', async () => {
  const dir = mk({ '0001_a.sql': 'A', '0002_x_optional.sql': 'O', '0003_c.sql': 'C' });
  const db = createFakeDb();
  const r = await migrateUp(db, dir);
  assert.deepEqual(r.applied, ['0001_a.sql', '0003_c.sql']);
  assert.deepEqual((await migrationStatus(db, dir)).problems, []);
  const r2 = await migrateUp(db, dir, { withOptional: true });
  assert.deepEqual(r2.applied, ['0002_x_optional.sql']);
});

test('ficheiros SQL reais do repositório: 6 migrações, ordem 0001-0006, só a 0006 é opcional, sem BEGIN/COMMIT', () => {
  const dir = fileURLToPath(new URL('../../../db/migrations', import.meta.url));
  const m = discoverMigrations(dir);
  assert.deepEqual(m.map((x) => x.version), ['0001', '0002', '0003', '0004', '0005', '0006']);
  assert.deepEqual(m.filter((x) => x.optional).map((x) => x.version), ['0006']);
  const stripBodies = (sql: string) => sql.replace(/\$(\w*)\$[\s\S]*?\$\1\$/g, '').replace(/--[^\n]*/g, '');
  for (const x of m) { assert.ok(!/^\s*(BEGIN|COMMIT|ROLLBACK)\s*;/im.test(stripBodies(x.sql)), `${x.file} não deve ter controlo de transação (o executor trata disso)`); assert.match(x.checksum, /^[0-9a-f]{64}$/); }
  const plan = planMigrations(m, []); assert.equal(plan.problems.length, 0); assert.equal(plan.pending.length, 5);
});
