// Ligação ao PostgreSQL (Aiven). A lógica (transações, configuração TLS) é pura e testável;
// só createDb() carrega o pacote "pg" (import dinâmico) e por isso não corre sem ele instalado.
import { readFileSync } from 'node:fs';
import type { DbConfig } from './config.ts';

export interface QueryResult<R> { rows: R[]; rowCount: number | null }
export interface Queryable {
  query<R = Record<string, unknown>>(text: string, params?: readonly unknown[]): Promise<QueryResult<R>>;
}
export interface Db extends Queryable {
  /** Executa fn numa transação: COMMIT se resolver, ROLLBACK se lançar. */
  tx<T>(fn: (q: Queryable) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

interface ClientLike extends Queryable { release(err?: unknown): void }
interface PoolLike extends Queryable { connect(): Promise<ClientLike>; end(): Promise<void> }

export function wrapPool(pool: PoolLike): Db {
  return {
    query: (text, params) => pool.query(text, params),
    async tx<T>(fn: (q: Queryable) => Promise<T>): Promise<T> {
      const client = await pool.connect();
      let broken: unknown;
      try {
        await client.query('BEGIN');
        const out = await fn({ query: (t, p) => client.query(t, p) });
        await client.query('COMMIT');
        return out;
      } catch (err) {
        try { await client.query('ROLLBACK'); } catch (rollbackErr) { broken = rollbackErr; }
        throw err;
      } finally {
        client.release(broken); // se o ROLLBACK falhou, a ligação é descartada em vez de reutilizada
      }
    },
    close: () => pool.end(),
  };
}

export interface PgPoolOptions {
  connectionString: string;
  ssl: { rejectUnauthorized: true; ca?: string } | undefined;
  max: number;
  statement_timeout: number;
  idleTimeoutMillis: number;
  connectionTimeoutMillis: number;
  application_name: string;
}

/**
 * Constrói as opções do pool. O parâmetro sslmode é removido do URL e o TLS é configurado explicitamente
 * (sempre COM verificação de certificado quando ativo): evita o comportamento ambíguo de "sslmode=require"
 * entre versões do driver. Para a Aiven, fornecer o CA em DATABASE_CA_CERT_PATH.
 */
export function buildPgConfig(cfg: DbConfig, readFile: (p: string) => string = (p) => readFileSync(p, 'utf8')): PgPoolOptions {
  const u = new URL(cfg.url);
  const sslmode = u.searchParams.get('sslmode');
  u.searchParams.delete('sslmode');
  const useTls = sslmode !== null && sslmode !== 'disable';
  let ssl: PgPoolOptions['ssl'];
  if (useTls) {
    ssl = { rejectUnauthorized: true };
    if (cfg.caCertPath) ssl.ca = readFile(cfg.caCertPath);
  }
  return {
    connectionString: u.toString(), ssl, max: cfg.poolMax, statement_timeout: cfg.statementTimeoutMs,
    idleTimeoutMillis: 30_000, connectionTimeoutMillis: 10_000, application_name: 'criativoao-api',
  };
}

export async function createDb(cfg: DbConfig): Promise<Db> {
  const mod = (await import('pg')) as unknown as { default?: { Pool: new (o: PgPoolOptions) => PoolLike }; Pool?: new (o: PgPoolOptions) => PoolLike };
  const Pool = mod.default?.Pool ?? mod.Pool;
  if (!Pool) throw new Error('Pacote "pg" não encontrado: execute npm install.');
  const pool = new Pool(buildPgConfig(cfg));
  return wrapPool(pool);
}
