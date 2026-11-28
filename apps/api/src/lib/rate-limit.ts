// Limitador de janela deslizante em memória (1 instância). Memória limitada: nunca cresce sem teto.
export interface RateDecision { allowed: boolean; remaining: number; retryAfterSeconds: number }
export interface RateLimiter {
  /** Consulta sem contar. */ check(key: string): RateDecision;
  /** Conta uma ocorrência (ex.: tentativa de login falhada). */ record(key: string): void;
  /** check + record. */ hit(key: string): RateDecision;
  reset(key: string): void;
  readonly size: number;
}

export function createRateLimiter(o: { windowMs: number; max: number; maxKeys?: number; now?: () => number }): RateLimiter {
  const now = o.now ?? Date.now;
  const maxKeys = o.maxKeys ?? 10_000;
  const hits = new Map<string, number[]>();
  const prune = (key: string, t: number): number[] => {
    const list = (hits.get(key) ?? []).filter((x) => t - x < o.windowMs);
    if (list.length) hits.set(key, list); else hits.delete(key);
    return list;
  };
  const decision = (list: number[], t: number): RateDecision => {
    if (list.length < o.max) return { allowed: true, remaining: o.max - list.length, retryAfterSeconds: 0 };
    return { allowed: false, remaining: 0, retryAfterSeconds: Math.max(1, Math.ceil((list[0]! + o.windowMs - t) / 1000)) };
  };
  const record = (key: string) => {
    const t = now();
    const list = prune(key, t); list.push(t);
    hits.delete(key); hits.set(key, list); // reinsere: mantém a ordem por "mais recente" para evicção
    while (hits.size > maxKeys) { const oldest = hits.keys().next().value as string; hits.delete(oldest); }
  };
  return {
    check: (key) => { const t = now(); return decision(prune(key, t), t); },
    record,
    hit(key) { const t = now(); const d = decision(prune(key, t), t); if (d.allowed) record(key); return d; },
    reset: (key) => { hits.delete(key); },
    get size() { return hits.size; },
  };
}
