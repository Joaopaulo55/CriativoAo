// Handlers HTTP de autenticação. Web: sessão só em cookie httpOnly (o token NÃO vai no corpo => XSS não o rouba).
// Nativo (X-Client: android|ios): token no corpo, para guardar em armazenamento seguro do SO.
import { rateLimited } from '../../lib/errors.ts';
import type { RateLimiter } from '../../lib/rate-limit.ts';
import { clearCookie, serializeCookie } from '../../lib/tokens.ts';
import type { HttpRequest, HttpResponse, Route } from '../../http/types.ts';
import type { AuthService, ClientInfo, SessionInfo } from './auth.service.ts';
import type { ClientKind } from './auth.repo.ts';
import { parseLogin, parseRegister } from './auth.validate.ts';

export interface AuthRoutesDeps {
  auth: AuthService; cookieName: string; cookieDomain: string | undefined; cookieSecure: boolean;
  limiters: { loginIp: RateLimiter; loginId: RateLimiter; register: RateLimiter };
}

export function clientOf(req: HttpRequest): ClientInfo {
  const h = (req.headers['x-client'] ?? 'web').toLowerCase();
  const client: ClientKind = h === 'android' || h === 'ios' ? h : 'web';
  return { client, userAgent: req.headers['user-agent'] ?? null, ip: req.ip };
}

export function authRoutes(d: AuthRoutesDeps): Route[] {
  const cookieFor = (s: SessionInfo) => serializeCookie(d.cookieName, s.token, { maxAgeSeconds: Math.floor((s.expiresAt.getTime() - Date.now()) / 1000), domain: d.cookieDomain, secure: d.cookieSecure });
  const sessionResponse = (status: number, userId: string, s: SessionInfo, extra: object = {}): HttpResponse => {
    if (s.client === 'web') return { status, setCookies: [cookieFor(s)], body: { data: { userId, ...extra } } };
    return { status, body: { data: { userId, ...extra, session: { token: s.token, expiresAt: s.expiresAt.toISOString() } } } };
  };

  return [
    { method: 'POST', path: '/v1/auth/register', auth: 'public', async handler(req) {
      const rl = d.limiters.register.hit(`ip:${req.ip}`);
      if (!rl.allowed) throw rateLimited(rl.retryAfterSeconds);
      const out = await d.auth.register(parseRegister(req.body), clientOf(req));
      return sessionResponse(201, out.userId, out.session);
    } },

    { method: 'POST', path: '/v1/auth/login', auth: 'public', async handler(req) {
      const input = parseLogin(req.body);
      const idKey = `id:${input.identifier}`, ipKey = `ip:${req.ip}`;
      for (const [rl, key] of [[d.limiters.loginIp, ipKey], [d.limiters.loginId, idKey]] as const) {
        const c = rl.check(key);
        if (!c.allowed) throw rateLimited(c.retryAfterSeconds);
      }
      try {
        const out = await d.auth.login(input, clientOf(req));
        d.limiters.loginId.reset(idKey); // sucesso limpa só a conta, não o IP (um atacante não limpa o seu contador acertando uma vez)
        return sessionResponse(200, out.userId, out.session);
      } catch (e) {
        d.limiters.loginIp.record(ipKey); d.limiters.loginId.record(idKey); // só falhas contam
        throw e;
      }
    } },

    { method: 'POST', path: '/v1/auth/logout', auth: 'user', async handler(_req, ctx) {
      await d.auth.logout(ctx.principal!.sessionId);
      return { status: 200, setCookies: [clearCookie(d.cookieName, { domain: d.cookieDomain, secure: d.cookieSecure })], body: { data: { loggedOut: true } } };
    } },

    { method: 'POST', path: '/v1/auth/logout-all', auth: 'user', async handler(_req, ctx) {
      const n = await d.auth.logoutAll(ctx.principal!.userId);
      return { status: 200, setCookies: [clearCookie(d.cookieName, { domain: d.cookieDomain, secure: d.cookieSecure })], body: { data: { sessionsRevoked: n } } };
    } },

    { method: 'GET', path: '/v1/me', auth: 'user', async handler(_req, ctx) {
      return { status: 200, body: { data: await d.auth.me(ctx.principal!) } };
    } },
  ];
}
