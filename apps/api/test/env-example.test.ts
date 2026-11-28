import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadConfig, ConfigError } from '../src/lib/config.ts';

const path = fileURLToPath(new URL('../../../.env.example', import.meta.url));
function parse(text: string, uncomment: RegExp | null = null): Record<string, string> {
  const env: Record<string, string> = {};
  for (const raw of text.split('\n')) {
    let line = raw.trim();
    if (uncomment && /^#\s*[A-Z0-9_]+=/.test(line) && uncomment.test(line)) line = line.replace(/^#\s*/, '');
    if (!line || line.startsWith('#')) continue;
    const i = line.indexOf('='); if (i < 1) continue;
    let v = line.slice(i + 1).replace(/\s+#.*$/, '').trim();
    if (/^".*"$/.test(v)) v = v.slice(1, -1);
    env[line.slice(0, i).trim()] = v;
  }
  return env;
}
const text = readFileSync(path, 'utf8');

test('.env.example copiado tal como está é uma configuração de desenvolvimento VÁLIDA (R2/email/pagamentos desligados)', () => {
  const env = parse(text);
  for (const k of ['DATABASE_URL', 'API_BASE_URL', 'WEB_BASE_URL', 'CORS_ALLOWED_ORIGINS']) assert.ok(env[k], `${k} em falta no exemplo`);
  const c = loadConfig(env);
  assert.equal(c.storage.configured, false); assert.equal(c.email.configured, false); assert.equal(c.payments.enabled, false); assert.equal(c.env, 'development');
});

test('.env.example: o bloco R2 descomentado (com valores) liga o armazenamento', () => {
  const env = parse(text, /^#\s*R2_/);
  Object.assign(env, { R2_ACCESS_KEY_ID: 'k', R2_SECRET_ACCESS_KEY: 's', R2_ENDPOINT: 'https://abc.r2.cloudflarestorage.com' });
  assert.equal(loadConfig(env).storage.configured, true);
});

test('.env.example não contém segredos reais (padrões de chaves conhecidas)', () => {
  assert.ok(!/AKIA[0-9A-Z]{12,}|ghp_[A-Za-z0-9]{20,}|github_pat_|-----BEGIN|postgres:\/\/[^:\s]+:(?!PASSWORD)[^@\s]{6,}@/.test(text));
});

test('produção com o exemplo cru é REJEITADA (salt de exemplo, http, sem sslmode...): não dá para ir para produção sem configurar', () => {
  const env = { ...parse(text), NODE_ENV: 'production' };
  assert.throws(() => loadConfig(env), (e: unknown) => e instanceof ConfigError && e.problems.length >= 3);
});
