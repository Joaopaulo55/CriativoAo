// Uso:  node src/cli/migrate.ts <status|up|seed> [--with-optional] [--dry-run] [--dir <pasta>]
// Lê DATABASE_URL (e opcionais) do ambiente; em desenvolvimento carrega ./.env se existir.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadDbConfig, ConfigError } from '../lib/config.ts';
import { createDb } from '../lib/db.ts';
import { migrateUp, migrationStatus, runSeeds, MigrationError } from '../lib/migrator.ts';

const repoRoot = fileURLToPath(new URL('../../../../', import.meta.url));
const args = process.argv.slice(2);
const command = args[0];
const flag = (n: string) => args.includes(n);
const dirArg = args.indexOf('--dir');
const migrationsDir = dirArg >= 0 && args[dirArg + 1] ? args[dirArg + 1]! : `${repoRoot}db/migrations`;
const seedsDir = `${repoRoot}db/seeds`;

if (!['status', 'up', 'seed'].includes(command ?? '')) {
  console.error('Uso: migrate <status|up|seed> [--with-optional] [--dry-run] [--dir <pasta>]');
  process.exit(2);
}
if (process.env['NODE_ENV'] !== 'production') {
  for (const f of [`${process.cwd()}/.env`, `${repoRoot}.env`]) if (existsSync(f)) { process.loadEnvFile(f); break; }
}

let exitCode = 0;
try {
  const db = await createDb(loadDbConfig(process.env));
  try {
    const withOptional = flag('--with-optional');
    if (command === 'status') {
      const s = await migrationStatus(db, migrationsDir, { withOptional });
      console.log(`aplicadas: ${s.applied.length} | por aplicar: ${s.pending.length}`);
      for (const p of s.pending) console.log(`  pendente: ${p.file}`);
      for (const p of s.problems) console.log(`  PROBLEMA: ${p}`);
      if (s.problems.length) exitCode = 1;
    } else if (command === 'up') {
      const r = await migrateUp(db, migrationsDir, { withOptional, dryRun: flag('--dry-run'), log: console.log });
      console.log(`concluído: ${r.applied.length} aplicada(s), ${r.skipped.length} ignorada(s), ${r.pending.length} por aplicar`);
    } else {
      await runSeeds(db, seedsDir, console.log);
    }
  } finally {
    await db.close();
  }
} catch (e) {
  if (e instanceof ConfigError || e instanceof MigrationError) console.error(e.message);
  else console.error('Erro:', e instanceof Error ? e.message : e);
  exitCode = 1;
}
process.exit(exitCode);
