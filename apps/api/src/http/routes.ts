import type { Config } from '../lib/config.ts';
import type { Db } from '../lib/db.ts';
import type { PasswordHasher } from '../lib/passwords.ts';
import { createRateLimiter } from '../lib/rate-limit.ts';
import type { ObjectStorage } from '../lib/storage.ts';
import { createAuthRepo } from '../modules/auth/auth.repo.ts';
import { authRoutes } from '../modules/auth/auth.handlers.ts';
import { createAuthService } from '../modules/auth/auth.service.ts';
import type { AuthService } from '../modules/auth/auth.service.ts';
import { healthRoutes } from '../modules/health/health.handlers.ts';
import { uploadsRoutes } from '../modules/uploads/uploads.handlers.ts';
import { createUploadsRepo } from '../modules/uploads/uploads.repo.ts';
import { createUploadsService } from '../modules/uploads/uploads.service.ts';
import type { Route } from './types.ts';

export interface AppDeps { config: Config; db: Db; storage: ObjectStorage; hasher: PasswordHasher }

/** Compõe serviços e rotas. Único sítio que conhece as implementações concretas. */
export function buildApp(d: AppDeps): { routes: Route[]; auth: AuthService } {
  const { config: c } = d;
  const auth = createAuthService({ repo: createAuthRepo(d.db), hasher: d.hasher, session: { ttlDays: c.session.ttlDays, idleTtlDays: c.session.idleTtlDays }, passwordMinLength: c.passwords.minLength });
  const uploads = createUploadsService({
    repo: createUploadsRepo(d.db), storage: d.storage, limits: c.uploads,
    limiter: createRateLimiter({ windowMs: 3_600_000, max: c.rateLimits.uploadPerHour }),
  });
  const routes: Route[] = [
    ...healthRoutes({ db: d.db, features: { storage: d.storage.configured, email: c.email.configured, payments: c.payments.enabled } }),
    ...authRoutes({
      auth, cookieName: c.session.cookieName, cookieDomain: c.session.cookieDomain, cookieSecure: c.session.cookieSecure,
      limiters: {
        loginIp: createRateLimiter({ windowMs: 15 * 60_000, max: c.rateLimits.loginPer15Min }),
        loginId: createRateLimiter({ windowMs: 15 * 60_000, max: c.rateLimits.loginPer15Min }),
        register: createRateLimiter({ windowMs: 3_600_000, max: c.rateLimits.registerPerHour }),
      },
    }),
    ...uploadsRoutes({ uploads }),
  ];
  return { routes, auth };
}
