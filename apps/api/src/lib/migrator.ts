// Executor de migrações SQL versionadas (db/migrations/NNNN_nome.sql).
// Garantias: ordem estrita, 1 transação por ficheiro, deteção de ficheiros alterados depois de aplicados,
// deteção de lacunas, lock consultivo contra execuções concorrentes. Ficheiros com "optional" no nome
// só correm com withOptional=true.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { Db, Queryable } from './db.ts';

export const MIGRATION_LOCK_KEY = 7243950001; // constante arbitrária para pg_advisory_xact_lock

export interface MigrationFile { version: string; name: string; file: string; sql: string; checksum: string; optional: boolean }
export interface AppliedMigration { version: string; name: string; checksum: string }
export interface Plan { pending: MigrationFile[]; problems: string[] }
export interface MigrateResult { applied: string[]; skipped: string[]; pending: string[] }

export class MigrationError extends Error {
  readonly problems: string[];
  constructor(problems: string[]) {
    super(`Migrações inconsistentes:\n - ${problems.join('\n - ')}`);
    this.name = 'MigrationError';
    this.problems = problems;
  }
}

const FILE_RE = /^(\d{4})_([a-z0-9_]+)\.sql$/;
const checksumOf = (sql: string) => createHash('sha256').update(sql.replace(/\r\n/g, '\n')).digest('hex');

export function discoverMigrations(dir: string): MigrationFile[] {
  const out: MigrationFile[] = [];
  for (const file of readdirSync(dir).sort()) {
    const m = FILE_RE.exec(file);
    if (!m) continue;
    const sql = readFileSync(path.join(dir, file), 'utf8');
    out.push({ version: m[1]!, name: m[2]!, file, sql, checksum: checksumOf(sql), optional: m[2]!.includes('optional') });
  }
  return out;
}

export function planMigrations(available: MigrationFile[], applied: AppliedMigration[], opts: { withOptional?: boolean } = {}): Plan {
  const problems: string[] = [];
  const byVersion = new Map<string, MigrationFile>();
  for (const m of available) {
    if (byVersion.has(m.version)) problems.push(`versão duplicada em disco: ${m.version} (${byVersion.get(m.version)!.file} e ${m.file})`);
    byVersion.set(m.version, m);
  }
  const appliedSet = new Set(applied.map((a) => a.version));
  for (const a of applied) {
    const f = byVersion.get(a.version);
    if (!f) problems.push(`a migração ${a.version}_${a.name} está aplicada mas o ficheiro não existe em disco`);
    else if (f.checksum !== a.checksum) problems.push(`a migração ${f.file} foi ALTERADA depois de aplicada (checksum diferente). Crie uma migração nova em vez de editar`);
  }
  const required = available.filter((m) => !m.optional);
  const highestApplied = [...appliedSet].sort().at(-1);
  if (highestApplied) {
    for (const m of required) if (m.version < highestApplied && !appliedSet.has(m.version)) problems.push(`lacuna: ${m.file} não foi aplicada mas existe uma migração posterior (${highestApplied}) aplicada`);
  }
  const pending = available.filter((m) => !appliedSet.has(m.version) && (opts.withOptional || !m.optional));
  return { pending, problems };
}

async function ensureTable(db: Db): Promise<void> {
  await db.tx(async (q) => {
    await q.query('SELECT pg_advisory_xact_lock($1)', [MIGRATION_LOCK_KEY]);
    await q.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      version text PRIMARY KEY, name text NOT NULL, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())`);
  });
}

async function readApplied(q: Queryable): Promise<AppliedMigration[]> {
  const r = await q.query<AppliedMigration>('SELECT version, name, checksum FROM schema_migrations ORDER BY version');
  return r.rows;
}

export async function migrationStatus(db: Db, dir: string, opts: { withOptional?: boolean } = {}): Promise<Plan & { applied: AppliedMigration[] }> {
  await ensureTable(db);
  const applied = await readApplied(db);
  return { ...planMigrations(discoverMigrations(dir), applied, opts), applied };
}

export async function migrateUp(db: Db, dir: string, opts: { withOptional?: boolean; dryRun?: boolean; log?: (m: string) => void } = {}): Promise<MigrateResult> {
  const log = opts.log ?? (() => {});
  const { pending, problems } = await migrationStatus(db, dir, opts);
  if (problems.length) throw new MigrationError(problems);
  const result: MigrateResult = { applied: [], skipped: [], pending: pending.map((m) => m.file) };
  if (opts.dryRun) { log(`dry-run: ${pending.length} migração(ões) por aplicar`); return result; }
  for (const m of pending) {
    const outcome = await db.tx(async (q) => {
      await q.query('SELECT pg_advisory_xact_lock($1)', [MIGRATION_LOCK_KEY]);
      // Re-verifica dentro do lock: outra instância pode ter aplicado entretanto.
      if ((await readApplied(q)).some((a) => a.version === m.version)) return 'skipped' as const;
      await q.query(m.sql);
      await q.query('INSERT INTO schema_migrations (version, name, checksum) VALUES ($1, $2, $3)', [m.version, m.name, m.checksum]);
      return 'applied' as const;
    });
    (outcome === 'applied' ? result.applied : result.skipped).push(m.file);
    log(`${outcome === 'applied' ? 'aplicada' : 'já aplicada por outro processo'}: ${m.file}`);
  }
  result.pending = [];
  return result;
}

/** Seeds são idempotentes (ON CONFLICT DO NOTHING) e correm sempre, cada um na sua transação. */
export async function runSeeds(db: Db, dir: string, log: (m: string) => void = () => {}): Promise<string[]> {
  const done: string[] = [];
  for (const file of readdirSync(dir).filter((f) => /^\d{4}_[a-z0-9_]+\.sql$/.test(f)).sort()) {
    const sql = readFileSync(path.join(dir, file), 'utf8');
    await db.tx(async (q) => { await q.query(sql); });
    done.push(file);
    log(`seed executado: ${file}`);
  }
  return done;
}
