// Logger JSON (1 linha por evento) com redação automática de campos sensíveis.
export type Level = 'debug' | 'info' | 'warn' | 'error';
export interface Logger { debug(msg: string, f?: object): void; info(msg: string, f?: object): void; warn(msg: string, f?: object): void; error(msg: string, f?: object): void }
const ORDER: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };
const SENSITIVE = /pass(word)?|secret|token|authorization|cookie|api[-_]?key|credential|hash|salt|set-cookie/i;

export function redact(value: unknown, depth = 0): unknown {
  if (depth > 6) return '[profundo]';
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1));
  if (value instanceof Error) return { name: value.name, message: value.message, stack: value.stack?.split('\n').slice(0, 6).join('\n') };
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = SENSITIVE.test(k) ? '[REDIGIDO]' : redact(v, depth + 1);
    return out;
  }
  if (typeof value === 'string' && /^postgres(ql)?:\/\/[^@\s]+@/.test(value)) return value.replace(/\/\/[^@\s]+@/, '//[REDIGIDO]@');
  return value;
}

export function createLogger(level: Level, write: (line: string) => void = (l) => process.stdout.write(l + '\n'), now: () => Date = () => new Date()): Logger {
  const emit = (lvl: Level, msg: string, f?: object) => {
    if (ORDER[lvl] < ORDER[level]) return;
    write(JSON.stringify({ time: now().toISOString(), level: lvl, msg, ...(f ? (redact(f) as object) : {}) }));
  };
  return { debug: (m, f) => emit('debug', m, f), info: (m, f) => emit('info', m, f), warn: (m, f) => emit('warn', m, f), error: (m, f) => emit('error', m, f) };
}
