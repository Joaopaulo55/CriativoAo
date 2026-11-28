// Núcleo HTTP: CORS, anti-CSRF, autenticação, encaminhamento e tradução de erros.
// O adaptador do Express (express-adapter.ts) só converte pedidos/respostas para estes tipos.
import { AppError, forbidden, notFound, toErrorResponse, unauthenticated } from '../lib/errors.ts';
import type { Logger } from '../lib/logger.ts';
import { extractCredentials, isPlausibleToken } from '../lib/tokens.ts';
import type { Credentials } from '../lib/tokens.ts';
import type { HttpRequest, HttpResponse, Principal, Route } from './types.ts';

export interface DispatcherOptions {
  routes: Route[];
  /** Resolve um token para o utilizador autenticado, ou null se inválido/expirado/revogado. */
  authenticate: (token: string) => Promise<Principal | null>;
  corsAllowedOrigins: readonly string[]; cookieName: string; production: boolean; logger: Logger;
}
export interface Dispatcher {
  handle(req: HttpRequest): Promise<HttpResponse>;
  /** Para o adaptador saber se deve processar multipart antes de chamar handle(). */
  match(method: string, path: string): { route: Route; params: Record<string, string> } | null;
}

const UNSAFE = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
export const CSRF_HEADER = 'x-requested-with';
export const CSRF_VALUE = 'criativoao';

export function securityHeaders(production: boolean): Record<string, string> {
  const h: Record<string, string> = {
    'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'", 'Cache-Control': 'no-store',
  };
  if (production) h['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains';
  return h;
}

export function corsHeaders(origin: string | undefined, allowed: readonly string[]): Record<string, string> {
  if (!origin || !allowed.includes(origin)) return {};
  return { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Credentials': 'true', Vary: 'Origin', 'Access-Control-Expose-Headers': 'Retry-After, X-Request-Id' };
}

function compile(path: string): { re: RegExp; names: string[] } {
  const names: string[] = [];
  const src = path.split('/').map((seg) => {
    if (seg.startsWith(':')) { names.push(seg.slice(1)); return '([^/]+)'; }
    return seg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }).join('/');
  return { re: new RegExp(`^${src}/?$`), names };
}

export function createDispatcher(o: DispatcherOptions): Dispatcher {
  const compiled = o.routes.map((route) => ({ route, ...compile(route.path) }));
  const match: Dispatcher['match'] = (method, path) => {
    for (const c of compiled) {
      if (c.route.method !== method) continue;
      const m = c.re.exec(path);
      if (!m) continue;
      const params: Record<string, string> = {};
      c.names.forEach((n, i) => { try { params[n] = decodeURIComponent(m[i + 1]!); } catch { params[n] = ''; } });
      return { route: c.route, params };
    }
    return null;
  };
  const base = securityHeaders(o.production);

  async function handle(req: HttpRequest): Promise<HttpResponse> {
    const origin = req.headers['origin'];
    const cors = corsHeaders(origin, o.corsAllowedOrigins);
    const common = { ...base, ...cors, 'X-Request-Id': req.requestId };
    const done = (r: HttpResponse): HttpResponse => ({ ...r, headers: { ...common, ...(r.headers ?? {}) } });
    try {
      if (req.method === 'OPTIONS') {
        if (!Object.keys(cors).length) return done({ status: 204 });
        return done({ status: 204, headers: { 'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With, X-Client, Idempotency-Key', 'Access-Control-Max-Age': '600' } });
      }
      const unsafe = UNSAFE.has(req.method);
      // Origin presente e não permitido, em método não seguro: pedido cross-site de um browser => recusar.
      if (unsafe && origin && !cors['Access-Control-Allow-Origin']) throw forbidden('Origem não permitida.');

      const found = match(req.method, req.path);
      if (!found) throw notFound();
      const { route, params } = found;

      let principal: Principal | null = null;
      const creds: Credentials | null = extractCredentials(req.headers, o.cookieName);
      if (route.auth !== 'public' && req.headers['authorization'] && !creds) throw unauthenticated();
      if (creds && route.auth !== 'public') {
        principal = isPlausibleToken(creds.token) ? await o.authenticate(creds.token) : null;
        if (principal) principal = { ...principal, via: creds.via };
      }
      if (route.auth === 'user' && !principal) throw unauthenticated();

      // CSRF (só relevante com cookie): Origin permitido E cabeçalho personalizado (um <form> cross-site não o consegue enviar).
      if (principal && principal.via === 'cookie' && unsafe) {
        if (!origin || !cors['Access-Control-Allow-Origin']) throw forbidden('Pedido bloqueado (CSRF): origem em falta ou não permitida.');
        if (req.headers[CSRF_HEADER] !== CSRF_VALUE) throw forbidden('Pedido bloqueado (CSRF): cabeçalho de proteção em falta.');
      }

      const res = await route.handler(req, { principal, params });
      return done(res);
    } catch (err) {
      const isExpected = err instanceof AppError;
      if (!isExpected || err.status >= 500) o.logger.error('erro no pedido', { requestId: req.requestId, method: req.method, path: req.path, err });
      const e = toErrorResponse(err, req.requestId);
      return done({ status: e.status, headers: e.headers, body: e.body });
    }
  }
  return { handle, match };
}
