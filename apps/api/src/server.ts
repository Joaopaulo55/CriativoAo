// Ponto de entrada da API. Falha ao arrancar (fail-fast) se a configuração for inválida.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ConfigError, describeConfig, loadConfig } from './lib/config.ts';
import { createDb } from './lib/db.ts';
import { createLogger } from './lib/logger.ts';
import { createPasswordHasher } from './lib/passwords.ts';
import { createStorage } from './lib/storage.ts';
import { createDispatcher } from './http/dispatcher.ts';
import { createExpressApp } from './http/express-adapter.ts';
import { buildApp } from './http/routes.ts';

if (process.env['NODE_ENV'] !== 'production') {
  const root = fileURLToPath(new URL('../../../', import.meta.url));
  for (const f of [`${process.cwd()}/.env`, `${root}.env`]) if (existsSync(f)) { process.loadEnvFile(f); break; }
}

let config;
try { config = loadConfig(process.env); } catch (e) {
  if (e instanceof ConfigError) { console.error(e.message); process.exit(1); }
  throw e;
}
const logger = createLogger(config.logLevel);
const db = await createDb(config.db);
const storage = await createStorage(config.storage);
const hasher = await createPasswordHasher(config.passwords.argon2);
const { routes, auth } = buildApp({ config, db, storage, hasher });
const dispatcher = createDispatcher({ routes, authenticate: auth.authenticate, corsAllowedOrigins: config.corsAllowedOrigins, cookieName: config.session.cookieName, production: config.env === 'production', logger });
const app = await createExpressApp(dispatcher, { trustProxyHops: config.trustProxyHops, maxUploadBytes: config.uploads.maxBytes, production: config.env === 'production', logger });
const server = await app.listen(config.port);
logger.info('API iniciada', describeConfig(config));

let closing = false;
for (const sig of ['SIGTERM', 'SIGINT'] as const) process.on(sig, async () => {
  if (closing) return; closing = true;
  logger.info('a encerrar', { signal: sig });
  try { await server.close(); await db.close(); } finally { process.exit(0); }
});
