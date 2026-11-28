// Cliente HTTP da API, sem dependências de framework (web, mobile e testes). `fetch` é injetável.
import type { AuthResult, ClientErrorCode, ErrorCode, LoginRequest, MeDto, RegisterRequest } from './api-types.ts';
import type { FieldErrors } from './validation.ts';

export class ApiError extends Error {
  readonly status: number;
  readonly code: ErrorCode | ClientErrorCode;
  readonly details: unknown;
  readonly requestId: string | undefined;
  constructor(status: number, code: ErrorCode | ClientErrorCode, message: string, details?: unknown, requestId?: string) {
    super(message);
    this.name = 'ApiError'; this.status = status; this.code = code; this.details = details; this.requestId = requestId;
  }
  /** Falha de ligação/tempo esgotado (a API não chegou a responder). */
  get isNetwork(): boolean { return this.code === 'network_error' || this.code === 'timeout'; }
}

/** Extrai erros por campo de respostas 400 (details = {campo: mensagem}) e 409 (details = {field}). */
export function fieldErrorsOf(err: unknown): FieldErrors {
  if (!(err instanceof ApiError)) return {};
  const d = err.details;
  if (err.code === 'validation_error' && d && typeof d === 'object') {
    const out: FieldErrors = {};
    for (const [k, v] of Object.entries(d)) if (typeof v === 'string') out[k] = v;
    return out;
  }
  if (err.code === 'conflict' && d && typeof d === 'object' && typeof (d as { field?: unknown }).field === 'string') return { [(d as { field: string }).field]: err.message };
  return {};
}

export interface ApiClientOptions {
  baseUrl: string;
  fetch?: typeof fetch;
  /** 'web' usa cookie (credentials: include); 'android'/'ios' usam Bearer. */
  client?: 'web' | 'android' | 'ios';
  getToken?: () => string | null;
  timeoutMs?: number;
}

const CSRF_HEADER = 'X-Requested-With';
const CSRF_VALUE = 'criativoao';

export function createApiClient(opts: ApiClientOptions) {
  const base = opts.baseUrl.replace(/\/+$/, '');
  // Absoluto (http/https) ou relativo ao site ("/api": proxy por rewrite do Next, mantém cookies em 1.ª parte).
  if (!/^https?:\/\//.test(base) && !/^\/(?!\/)[A-Za-z0-9._~/-]*$/.test(base)) throw new Error('baseUrl da API deve ser http(s)://... ou um caminho relativo como "/api"');
  const doFetch = opts.fetch ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  const client = opts.client ?? 'web';
  const timeoutMs = opts.timeoutMs ?? 15_000;

  async function request<T>(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<T> {
    if (!path.startsWith('/')) throw new Error('o caminho deve começar por "/"');
    const headers: Record<string, string> = { Accept: 'application/json', 'X-Client': client };
    if (method !== 'GET') headers[CSRF_HEADER] = CSRF_VALUE;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (client !== 'web') { const t = opts.getToken?.(); if (t) headers['Authorization'] = `Bearer ${t}`; }
    const ctrl = new AbortController(); let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; ctrl.abort(); }, timeoutMs);
    let res: Response;
    try {
      const init: RequestInit = { method, headers, credentials: client === 'web' ? 'include' : 'omit', signal: ctrl.signal };
      if (body !== undefined) init.body = JSON.stringify(body);
      res = await doFetch(`${base}${path}`, init);
    } catch {
      throw timedOut ? new ApiError(0, 'timeout', 'O servidor demorou demasiado a responder.') : new ApiError(0, 'network_error', 'Não foi possível contactar o servidor. Verifique a ligação à internet.');
    } finally { clearTimeout(timer); }

    if (res.status === 204) return undefined as T;
    let json: unknown;
    try { json = await res.json(); } catch { json = undefined; }
    if (res.ok) {
      if (json && typeof json === 'object' && 'data' in json) return (json as { data: T }).data;
      throw new ApiError(res.status, 'invalid_response', 'Resposta inesperada do servidor.');
    }
    const e = (json && typeof json === 'object' ? (json as { error?: { code?: ErrorCode; message?: string; details?: unknown; requestId?: string } }).error : undefined);
    if (e && typeof e.code === 'string' && typeof e.message === 'string') throw new ApiError(res.status, e.code, e.message, e.details, e.requestId);
    throw new ApiError(res.status, 'invalid_response', 'Resposta inesperada do servidor.'); // ex.: página HTML de um proxy: nunca mostrada ao utilizador
  }

  return {
    request,
    auth: {
      register: (b: RegisterRequest) => request<AuthResult>('POST', '/v1/auth/register', b),
      login: (b: LoginRequest) => request<AuthResult>('POST', '/v1/auth/login', b),
      logout: () => request<{ loggedOut: boolean }>('POST', '/v1/auth/logout'),
      logoutAll: () => request<{ sessionsRevoked: number }>('POST', '/v1/auth/logout-all'),
      me: () => request<MeDto>('GET', '/v1/me'),
    },
  };
}
export type ApiClient = ReturnType<typeof createApiClient>;
