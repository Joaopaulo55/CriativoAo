// Configuração validada a partir de variáveis de ambiente.
// - Falha ao arrancar (fail-fast) com TODOS os problemas listados de uma vez.
// - Nunca inclui valores de segredos nas mensagens de erro nem em describeConfig().

export class ConfigError extends Error {
  readonly problems: string[];
  constructor(problems: string[]) {
    super(`Configuração inválida:\n - ${problems.join('\n - ')}`);
    this.name = 'ConfigError';
    this.problems = problems;
  }
}

export type Env = Record<string, string | undefined>;
export type NodeEnv = 'development' | 'test' | 'production';

export interface DbConfig { url: string; caCertPath: string | undefined; poolMax: number; statementTimeoutMs: number; }
export interface StorageConfig {
  configured: boolean; endpoint: string; accessKeyId: string; secretAccessKey: string;
  bucketPublic: string; bucketPrivate: string; publicBaseUrl: string; signedUrlTtlSeconds: number;
}
export interface Config {
  env: NodeEnv; port: number; apiBaseUrl: string; webBaseUrl: string;
  corsAllowedOrigins: string[]; trustProxyHops: number; logLevel: 'debug' | 'info' | 'warn' | 'error';
  db: DbConfig;
  session: { cookieName: string; cookieDomain: string | undefined; cookieSecure: boolean; ttlDays: number; idleTtlDays: number };
  passwords: { minLength: number; argon2: { memoryKiB: number; timeCost: number; parallelism: number } };
  email: { configured: boolean; provider: string; from: string };
  storage: StorageConfig;
  uploads: { maxBytes: number; maxPixels: number; allowedMime: string[] };
  rateLimits: { loginPer15Min: number; registerPerHour: number; apiPerMin: number; anonPerMin: number; uploadPerHour: number; commentPerMin: number };
  payments: { enabled: boolean; provider: string };
  anonViewerHashSalt: string;
}

class Reader {
  readonly problems: string[] = [];
  readonly env: Env;
  constructor(env: Env) { this.env = env; }
  str(name: string, opts: { required?: boolean; def?: string } = {}): string {
    const raw = this.env[name];
    const v = raw === undefined || raw.trim() === '' ? undefined : raw.trim();
    if (v === undefined) {
      if (opts.required) this.problems.push(`${name} é obrigatória`);
      return opts.def ?? '';
    }
    return v;
  }
  int(name: string, def: number, min: number, max: number): number {
    const raw = this.env[name];
    if (raw === undefined || raw.trim() === '') return def;
    if (!/^-?\d+$/.test(raw.trim())) { this.problems.push(`${name} deve ser um inteiro`); return def; }
    const n = Number(raw.trim());
    if (n < min || n > max) { this.problems.push(`${name} deve estar entre ${min} e ${max}`); return def; }
    return n;
  }
  list(name: string, def: string[] = []): string[] {
    const raw = this.env[name];
    if (raw === undefined || raw.trim() === '') return def;
    return raw.split(',').map((s) => s.trim()).filter(Boolean);
  }
}

const ORIGIN_RE = /^[a-z][a-z0-9+.-]*:\/\/[^\s/?#]+$/i;
const isHttpUrl = (u: string) => { try { const p = new URL(u); return p.protocol === 'http:' || p.protocol === 'https:'; } catch { return false; } };

/** Só o necessário para migrações/CLI: não exige R2, email, etc. */
export function loadDbConfig(env: Env): DbConfig {
  const r = new Reader(env);
  const url = r.str('DATABASE_URL', { required: true });
  const production = env['NODE_ENV'] === 'production';
  if (url && !/^postgres(ql)?:\/\//.test(url)) r.problems.push('DATABASE_URL deve começar por postgres:// ou postgresql://');
  if (url && production && !/[?&]sslmode=(require|verify-ca|verify-full)\b/.test(url)) {
    r.problems.push('DATABASE_URL em produção deve incluir sslmode=require (a Aiven exige TLS)');
  }
  const caCertPath = r.str('DATABASE_CA_CERT_PATH') || undefined;
  const poolMax = r.int('DATABASE_POOL_MAX', 10, 1, 100);
  const statementTimeoutMs = r.int('DATABASE_STATEMENT_TIMEOUT_MS', 10000, 100, 600000);
  if (r.problems.length) throw new ConfigError(r.problems);
  return { url, caCertPath, poolMax, statementTimeoutMs };
}

export function loadConfig(env: Env): Config {
  const r = new Reader(env);
  const nodeEnvRaw = r.str('NODE_ENV', { def: 'development' });
  const nodeEnv: NodeEnv = nodeEnvRaw === 'production' || nodeEnvRaw === 'test' ? nodeEnvRaw : 'development';
  if (!['development', 'test', 'production'].includes(nodeEnvRaw)) r.problems.push('NODE_ENV deve ser development, test ou production');
  const production = nodeEnv === 'production';

  const apiBaseUrl = r.str('API_BASE_URL', { required: true });
  const webBaseUrl = r.str('WEB_BASE_URL', { required: true });
  for (const [n, u] of [['API_BASE_URL', apiBaseUrl], ['WEB_BASE_URL', webBaseUrl]] as const) {
    if (u && !isHttpUrl(u)) r.problems.push(`${n} deve ser um URL http(s) válido`);
    else if (u && production && !u.startsWith('https://')) r.problems.push(`${n} deve usar https em produção`);
  }

  const corsAllowedOrigins = r.list('CORS_ALLOWED_ORIGINS').map((o) => o.replace(/\/+$/, ''));
  if (corsAllowedOrigins.length === 0) r.problems.push('CORS_ALLOWED_ORIGINS é obrigatória (lista separada por vírgulas)');
  for (const o of corsAllowedOrigins) {
    if (o === '*' || o.includes('*')) r.problems.push('CORS_ALLOWED_ORIGINS não pode conter "*"');
    else if (!ORIGIN_RE.test(o)) r.problems.push(`CORS_ALLOWED_ORIGINS contém uma origem inválida: "${o}"`);
    else if (production && o.startsWith('http://')) r.problems.push(`CORS_ALLOWED_ORIGINS em produção não deve incluir http:// (${o})`);
  }

  let db: DbConfig;
  try { db = loadDbConfig(env); } catch (e) {
    if (e instanceof ConfigError) { r.problems.push(...e.problems); db = { url: '', caCertPath: undefined, poolMax: 10, statementTimeoutMs: 10000 }; } else throw e;
  }

  const cookieSecure = production;
  const session = {
    cookieName: r.str('SESSION_COOKIE_NAME', { def: 'criativoao_sid' }),
    cookieDomain: r.str('SESSION_COOKIE_DOMAIN') || undefined,
    cookieSecure,
    ttlDays: r.int('SESSION_TTL_DAYS', 30, 1, 365),
    idleTtlDays: r.int('SESSION_IDLE_TTL_DAYS', 14, 1, 365),
  };
  if (!/^[A-Za-z0-9_-]{3,64}$/.test(session.cookieName)) r.problems.push('SESSION_COOKIE_NAME tem caracteres inválidos');
  if (session.idleTtlDays > session.ttlDays) r.problems.push('SESSION_IDLE_TTL_DAYS não pode exceder SESSION_TTL_DAYS');

  const passwords = {
    minLength: r.int('PASSWORD_MIN_LENGTH', 10, 8, 64),
    argon2: { memoryKiB: r.int('ARGON2_MEMORY_KIB', 19456, 8192, 1048576), timeCost: r.int('ARGON2_TIME_COST', 2, 1, 10), parallelism: r.int('ARGON2_PARALLELISM', 1, 1, 16) },
  };

  // Email: configurado só se houver fornecedor; sem ele, endpoints dependentes respondem 503 (nunca fingem enviar).
  const emailProvider = r.str('EMAIL_PROVIDER');
  const emailFrom = r.str('EMAIL_FROM');
  if (emailProvider) {
    if (!emailFrom) r.problems.push('EMAIL_FROM é obrigatória quando EMAIL_PROVIDER está definido');
    if (emailProvider === 'smtp') { for (const n of ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS']) r.str(n, { required: true }); }
    else r.str('EMAIL_API_KEY', { required: true });
  }

  // R2: tudo ou nada. Configuração parcial é erro (evita "parece configurado mas falha em produção").
  const r2Names = ['R2_ENDPOINT', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET_PUBLIC', 'R2_BUCKET_PRIVATE', 'R2_PUBLIC_BASE_URL'] as const;
  const r2Set = r2Names.filter((n) => (env[n] ?? '').trim() !== '');
  const storage: StorageConfig = {
    configured: r2Set.length === r2Names.length,
    endpoint: r.str('R2_ENDPOINT'), accessKeyId: r.str('R2_ACCESS_KEY_ID'), secretAccessKey: r.str('R2_SECRET_ACCESS_KEY'),
    bucketPublic: r.str('R2_BUCKET_PUBLIC'), bucketPrivate: r.str('R2_BUCKET_PRIVATE'),
    publicBaseUrl: r.str('R2_PUBLIC_BASE_URL').replace(/\/+$/, ''),
    signedUrlTtlSeconds: r.int('R2_SIGNED_URL_TTL_SECONDS', 7200, 60, 86400),
  };
  if (r2Set.length > 0 && r2Set.length < r2Names.length) {
    const missing = r2Names.filter((n) => !r2Set.includes(n));
    r.problems.push(`Configuração R2 incompleta: faltam ${missing.join(', ')} (defina todas ou nenhuma)`);
  }
  if (storage.configured) {
    if (!isHttpUrl(storage.endpoint)) r.problems.push('R2_ENDPOINT deve ser um URL https válido');
    if (!isHttpUrl(storage.publicBaseUrl)) r.problems.push('R2_PUBLIC_BASE_URL deve ser um URL http(s) válido');
    if (storage.bucketPublic === storage.bucketPrivate) r.problems.push('R2_BUCKET_PUBLIC e R2_BUCKET_PRIVATE têm de ser buckets diferentes (imagens de capítulos não podem ser públicas)');
  }

  const uploads = {
    maxBytes: r.int('UPLOAD_MAX_BYTES', 10485760, 1024, 15728640),
    maxPixels: r.int('UPLOAD_MAX_PIXELS', 40000000, 1000, 200000000),
    allowedMime: r.list('UPLOAD_ALLOWED_MIME', ['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
  };
  for (const m of uploads.allowedMime) if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(m)) r.problems.push(`UPLOAD_ALLOWED_MIME contém um tipo não suportado: ${m}`);

  const rateLimits = {
    loginPer15Min: r.int('RATE_LIMIT_LOGIN_PER_15MIN', 10, 1, 1000), registerPerHour: r.int('RATE_LIMIT_REGISTER_PER_HOUR', 5, 1, 1000),
    apiPerMin: r.int('RATE_LIMIT_API_PER_MIN', 120, 1, 100000), anonPerMin: r.int('RATE_LIMIT_ANON_PER_MIN', 60, 1, 100000),
    uploadPerHour: r.int('RATE_LIMIT_UPLOAD_PER_HOUR', 60, 1, 10000), commentPerMin: r.int('RATE_LIMIT_COMMENT_PER_MIN', 5, 1, 1000),
  };

  const paymentsProvider = r.str('PAYMENTS_PROVIDER');
  if (paymentsProvider) r.str('PAYMENTS_WEBHOOK_SECRET', { required: true });

  const anonViewerHashSalt = r.str('ANON_VIEWER_HASH_SALT', { required: production });
  if (anonViewerHashSalt && (anonViewerHashSalt.length < 32 || /^CHANGE_ME/i.test(anonViewerHashSalt))) {
    if (production) r.problems.push('ANON_VIEWER_HASH_SALT deve ter ≥32 caracteres e não pode ser o valor de exemplo');
  }

  const logLevelRaw = r.str('LOG_LEVEL', { def: 'info' });
  const logLevel = (['debug', 'info', 'warn', 'error'] as const).find((l) => l === logLevelRaw);
  if (!logLevel) r.problems.push('LOG_LEVEL deve ser debug, info, warn ou error');

  const port = r.int('PORT', 4000, 1, 65535);
  const trustProxyHops = r.int('TRUST_PROXY_HOPS', 1, 0, 5);

  if (r.problems.length) throw new ConfigError(r.problems);
  return Object.freeze({
    env: nodeEnv, port, apiBaseUrl, webBaseUrl, corsAllowedOrigins, trustProxyHops, logLevel: logLevel ?? 'info',
    db, session, passwords, email: { configured: emailProvider !== '', provider: emailProvider, from: emailFrom },
    storage, uploads, rateLimits, payments: { enabled: paymentsProvider !== '', provider: paymentsProvider }, anonViewerHashSalt,
  });
}

/** Resumo seguro para logs de arranque: sem URLs com credenciais, sem chaves, sem sal. */
export function describeConfig(c: Config): Record<string, unknown> {
  let dbHost = 'invalid';
  try { dbHost = new URL(c.db.url).host; } catch { /* mantém 'invalid' */ }
  return {
    env: c.env, port: c.port, apiBaseUrl: c.apiBaseUrl, corsOrigins: c.corsAllowedOrigins.length,
    db: { host: dbHost, poolMax: c.db.poolMax, customCa: Boolean(c.db.caCertPath) },
    storage: c.storage.configured ? 'configured' : 'not_configured',
    email: c.email.configured ? c.email.provider : 'not_configured',
    payments: c.payments.enabled ? 'enabled' : 'disabled',
    cookieSecure: c.session.cookieSecure,
  };
}
