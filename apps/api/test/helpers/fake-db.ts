// Base de dados simulada: entende só as consultas do migrador; transações com rollback real do estado simulado.
import type { Db, Queryable, QueryResult } from '../../src/lib/db.ts';

export interface FakeDb extends Db {
  tableExists: boolean;
  applied: { version: string; name: string; checksum: string }[];
  executed: string[];
  txCount: number;
}

export function createFakeDb(): FakeDb {
  const state = { tableExists: false, applied: [] as FakeDb['applied'], executed: [] as string[] };
  const run = async <R,>(text: string, params?: readonly unknown[]): Promise<QueryResult<R>> => {
    if (text.includes('pg_advisory_xact_lock')) return { rows: [], rowCount: 0 };
    if (text.includes('CREATE TABLE IF NOT EXISTS schema_migrations')) { state.tableExists = true; return { rows: [], rowCount: 0 }; }
    if (text.startsWith('SELECT version, name, checksum FROM schema_migrations')) return { rows: state.applied.map((a) => ({ ...a })) as unknown as R[], rowCount: state.applied.length };
    if (text.startsWith('INSERT INTO schema_migrations')) { state.applied.push({ version: String(params![0]), name: String(params![1]), checksum: String(params![2]) }); return { rows: [], rowCount: 1 }; }
    if (text.includes('FAIL_ME')) throw new Error('falha simulada no SQL');
    state.executed.push(text.trim().slice(0, 60));
    return { rows: [], rowCount: 0 };
  };
  const db: FakeDb = {
    get tableExists() { return state.tableExists; },
    get applied() { return state.applied; },
    get executed() { return state.executed; },
    txCount: 0,
    query: run,
    async tx<T>(fn: (q: Queryable) => Promise<T>): Promise<T> {
      db.txCount++;
      const snap = { applied: state.applied.map((a) => ({ ...a })), executed: [...state.executed], tableExists: state.tableExists };
      try { return await fn({ query: run }); }
      catch (e) { state.applied = snap.applied; state.executed = snap.executed; state.tableExists = snap.tableExists; throw e; }
    },
    async close() {},
  } as FakeDb;
  return db;
}
