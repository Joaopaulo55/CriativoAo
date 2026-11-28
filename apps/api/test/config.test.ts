import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig, loadDbConfig, describeConfig, ConfigError } from '../src/lib/config.ts';

const base = {
  NODE_ENV: 'development', API_BASE_URL: 'http://localhost:4000', WEB_BASE_URL: 'http://localhost:3000',
  CORS_ALLOWED_ORIGINS: 'http://localhost:3000,capacitor://localhost', DATABASE_URL: 'postgres://u:p@localhost:5432/db',
};
const prod = {
  ...base, NODE_ENV: 'production', API_BASE_URL: 'https://api.x.ao', WEB_BASE_URL: 'https://www.x.ao',
  CORS_ALLOWED_ORIGINS: 'https://www.x.ao,capacitor://localhost', DATABASE_URL: 'postgres://u:p@h:1/db?sslmode=require',
  ANON_VIEWER_HASH_SALT: 'a'.repeat(40),
};
const problems = (env: Record<string, string>) => {
  try { loadConfig(env); return []; } catch (e) { assert.ok(e instanceof ConfigError); return e.problems; }
};

test('config mínima de desenvolvimento é válida e usa defaults', () => {
  const c = loadConfig(base);
  assert.equal(c.port, 4000); assert.equal(c.session.cookieSecure, false);
  assert.equal(c.storage.configured, false); assert.equal(c.email.configured, false); assert.equal(c.payments.enabled, false);
  assert.deepEqual(c.corsAllowedOrigins, ['http://localhost:3000', 'capacitor://localhost']);
  assert.ok(Object.isFrozen(c));
});

test('lista TODOS os problemas de uma vez, não só o primeiro', () => {
  const p = problems({ NODE_ENV: 'development' });
  assert.ok(p.some((x) => x.includes('API_BASE_URL')) && p.some((x) => x.includes('WEB_BASE_URL')));
  assert.ok(p.some((x) => x.includes('CORS_ALLOWED_ORIGINS')) && p.some((x) => x.includes('DATABASE_URL')));
});

test('CORS: rejeita "*" e origens malformadas', () => {
  assert.ok(problems({ ...base, CORS_ALLOWED_ORIGINS: '*' }).some((x) => x.includes('"*"')));
  assert.ok(problems({ ...base, CORS_ALLOWED_ORIGINS: 'localhost:3000' }).some((x) => x.includes('inválida')));
});

test('produção: https, sslmode, sal forte e cookie Secure', () => {
  const c = loadConfig(prod); assert.equal(c.session.cookieSecure, true);
  assert.ok(problems({ ...prod, API_BASE_URL: 'http://api.x.ao' }).some((x) => x.includes('https em produção')));
  assert.ok(problems({ ...prod, DATABASE_URL: 'postgres://u:p@h:1/db' }).some((x) => x.includes('sslmode')));
  assert.ok(problems({ ...prod, ANON_VIEWER_HASH_SALT: 'CHANGE_ME_64_RANDOM_HEX' }).some((x) => x.includes('ANON_VIEWER_HASH_SALT')));
  assert.ok(problems({ ...prod, ANON_VIEWER_HASH_SALT: '' }).some((x) => x.includes('ANON_VIEWER_HASH_SALT')));
  assert.ok(problems({ ...prod, CORS_ALLOWED_ORIGINS: 'http://www.x.ao' }).some((x) => x.includes('http://')));
});

test('R2: tudo ou nada; buckets distintos', () => {
  const full = { R2_ENDPOINT: 'https://acc.r2.cloudflarestorage.com', R2_ACCESS_KEY_ID: 'k', R2_SECRET_ACCESS_KEY: 's', R2_BUCKET_PUBLIC: 'pub', R2_BUCKET_PRIVATE: 'priv', R2_PUBLIC_BASE_URL: 'https://media.x.ao/' };
  const c = loadConfig({ ...base, ...full }); assert.equal(c.storage.configured, true); assert.equal(c.storage.publicBaseUrl, 'https://media.x.ao');
  const partial = problems({ ...base, R2_ENDPOINT: full.R2_ENDPOINT, R2_ACCESS_KEY_ID: 'k' });
  assert.ok(partial.some((x) => x.includes('incompleta') && x.includes('R2_SECRET_ACCESS_KEY')));
  assert.ok(problems({ ...base, ...full, R2_BUCKET_PRIVATE: 'pub' }).some((x) => x.includes('diferentes')));
});

test('email e pagamentos: exigem credenciais coerentes quando ativados', () => {
  assert.ok(problems({ ...base, EMAIL_PROVIDER: 'resend' }).some((x) => x.includes('EMAIL_FROM')));
  assert.ok(problems({ ...base, EMAIL_PROVIDER: 'smtp', EMAIL_FROM: 'a@b.ao' }).some((x) => x.includes('SMTP_HOST')));
  assert.ok(problems({ ...base, PAYMENTS_PROVIDER: 'x' }).some((x) => x.includes('PAYMENTS_WEBHOOK_SECRET')));
});

test('inteiros: valida formato e intervalos', () => {
  assert.ok(problems({ ...base, PORT: 'abc' }).some((x) => x.includes('PORT')));
  assert.ok(problems({ ...base, UPLOAD_MAX_BYTES: '99999999999' }).some((x) => x.includes('UPLOAD_MAX_BYTES')));
  assert.ok(problems({ ...base, SESSION_TTL_DAYS: '5', SESSION_IDLE_TTL_DAYS: '10' }).some((x) => x.includes('IDLE')));
});

test('mensagens de erro e describeConfig nunca contêm segredos', () => {
  const env = { ...prod, R2_ENDPOINT: 'https://a.r2.cloudflarestorage.com', R2_ACCESS_KEY_ID: 'AKIA_SECRET_ID', R2_SECRET_ACCESS_KEY: 'SUPER_SECRET_VALUE', R2_BUCKET_PUBLIC: 'p', R2_BUCKET_PRIVATE: 'p', R2_PUBLIC_BASE_URL: 'https://m.x.ao' };
  const p = problems(env).join(' ');
  assert.ok(!p.includes('SUPER_SECRET_VALUE') && !p.includes('AKIA_SECRET_ID'));
  const out = JSON.stringify(describeConfig(loadConfig({ ...prod, DATABASE_URL: 'postgres://user:PASS123@dbhost:5432/x?sslmode=require' })));
  assert.ok(!out.includes('PASS123') && !out.includes('user:') && !out.includes('a'.repeat(40)));
  assert.ok(out.includes('dbhost:5432'));
});

test('loadDbConfig: só exige a base de dados (para migrações)', () => {
  const d = loadDbConfig({ DATABASE_URL: 'postgresql://u:p@h/db' }); assert.equal(d.poolMax, 10);
  assert.throws(() => loadDbConfig({}), ConfigError);
});
