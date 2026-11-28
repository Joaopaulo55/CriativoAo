// Regras de autenticação. Sem I/O próprio: tudo por interfaces injetadas (repo, hasher, relógio).
import { randomUUID } from 'node:crypto';
import type { MeDto } from '@criativoao/shared';
import { AppError, forbidden, unauthenticated, validationError } from '../../lib/errors.ts';
import { checkPasswordPolicy } from '../../lib/passwords.ts';
import type { PasswordHasher } from '../../lib/passwords.ts';
import { generateSessionToken, hashToken } from '../../lib/tokens.ts';
import type { Principal } from '../../http/types.ts';
import type { AuthRepo, ClientKind, MeRecord } from './auth.repo.ts';
import type { LoginInput, RegisterInput } from './auth.validate.ts';

export interface AuthServiceDeps {
  repo: AuthRepo; hasher: PasswordHasher; now?: () => Date; newToken?: () => string;
  session: { ttlDays: number; idleTtlDays: number }; passwordMinLength: number;
}
export interface SessionInfo { id: string; token: string; expiresAt: Date; client: ClientKind }
export interface ClientInfo { client: ClientKind; userAgent: string | null; ip: string | null }
export type { MeDto };

const DAY = 86_400_000;
const TOUCH_EVERY_MS = 5 * 60_000; // não escrever na BD a cada pedido

export function createAuthService(d: AuthServiceDeps) {
  const now = d.now ?? (() => new Date());
  const newToken = d.newToken ?? generateSessionToken;

  async function openSession(userId: string, c: ClientInfo): Promise<SessionInfo> {
    const token = newToken();
    const expiresAt = new Date(now().getTime() + d.session.ttlDays * DAY);
    const { id } = await d.repo.createSession({ userId, tokenHash: hashToken(token), client: c.client, userAgent: c.userAgent, ip: c.ip, expiresAt });
    return { id, token, expiresAt, client: c.client };
  }

  return {
    async register(input: RegisterInput, c: ClientInfo): Promise<{ userId: string; session: SessionInfo }> {
      const problems = checkPasswordPolicy(input.password, { minLength: d.passwordMinLength, username: input.username, email: input.email });
      if (problems.length) throw validationError('Password não cumpre os requisitos.', { password: problems.join(' ') });
      const password = await d.hasher.hash(input.password);
      const { id } = await d.repo.registerUser({ email: input.email, username: input.username, displayName: input.displayName, password, accountType: input.accountType });
      await d.repo.markLogin(id, now());
      return { userId: id, session: await openSession(id, c) };
    },

    async login(input: LoginInput, c: ClientInfo): Promise<{ userId: string; session: SessionInfo }> {
      const generic = unauthenticated('Credenciais inválidas.');
      const user = await d.repo.findUserByIdentifier(input.identifier);
      if (!user || !user.password) {
        await d.hasher.verifyDummy(input.password); // mesma latência: não revela se a conta existe
        throw generic; // inclui contas legadas sem hash: não revelar (ver docs/09: fluxo de redefinição)
      }
      const res = await d.hasher.verify(user.password, input.password);
      if (!res.ok) throw generic;
      if (user.status !== 'active') throw forbidden('Esta conta está suspensa ou desativada.', { reason: 'account_not_active' });
      if (res.needsRehash) await d.repo.updatePassword(user.id, await d.hasher.hash(input.password)); // bcrypt legado -> argon2id
      await d.repo.markLogin(user.id, now());
      return { userId: user.id, session: await openSession(user.id, c) };
    },

    /** Resolve um token para o utilizador autenticado (ou null). Nunca lança por token inválido. */
    async authenticate(token: string): Promise<Principal | null> {
      const s = await d.repo.findSession(hashToken(token));
      if (!s || s.revokedAt) return null;
      const t = now().getTime();
      if (s.expiresAt.getTime() <= t) return null;
      if (s.lastSeenAt.getTime() + d.session.idleTtlDays * DAY <= t) return null; // inatividade
      if (s.userStatus !== 'active') return null;
      if (t - s.lastSeenAt.getTime() > TOUCH_EVERY_MS) await d.repo.touchSession(s.id, now());
      return { userId: s.userId, username: s.username, roles: s.roles, permissions: new Set(s.permissions), sessionId: s.id, via: 'bearer' };
    },

    logout: (sessionId: string) => d.repo.revokeSession(sessionId),
    logoutAll: (userId: string) => d.repo.revokeAllSessions(userId),

    async me(p: Principal): Promise<MeDto> {
      const m: MeRecord | null = await d.repo.getMe(p.userId);
      if (!m) throw new AppError(404, 'not_found', 'Conta não encontrada.');
      const isAdmin = p.roles.includes('admin');
      return {
        id: m.id, username: m.username, email: m.email, emailVerified: m.emailVerified, displayName: m.displayName, bio: m.bio, roles: [...p.roles],
        capabilities: { canUseCrao: m.isAuthor && p.roles.includes('author'), canModerate: isAdmin || p.roles.includes('moderator'), isAdmin },
      };
    },
    newRequestId: () => randomUUID(),
  };
}
export type AuthService = ReturnType<typeof createAuthService>;
