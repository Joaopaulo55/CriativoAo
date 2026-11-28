import { conflict } from '../../src/lib/errors.ts';
import type { PasswordHasher, StoredPassword } from '../../src/lib/passwords.ts';
import type { AuthRepo, SessionRecord, UserRecord, ClientKind } from '../../src/modules/auth/auth.repo.ts';

interface FakeUser extends UserRecord { bio: string | null; roles: string[]; permissions: string[]; isAuthor: boolean; lastLoginAt: Date | null }
interface FakeSession { rec: SessionRecord; client: ClientKind }
export interface FakeAuthRepo extends AuthRepo {
  users: Map<string, FakeUser>; sessions: Map<string, FakeSession>; touches: number; clock: { now: Date };
  addUser(u: Partial<FakeUser> & { username: string }): FakeUser;
}

export function createFakeAuthRepo(clock: { now: Date }): FakeAuthRepo {
  const users = new Map<string, FakeUser>(); const sessions = new Map<string, FakeSession>(); let n = 0; const state = { touches: 0 };
  const byHash = (h: Buffer) => h.toString('hex');
  const repo: FakeAuthRepo = {
    users, sessions, clock,
    get touches() { return state.touches; },
    addUser(u) {
      const id = `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
      const f: FakeUser = { id, email: null, password: null, status: 'active', mustResetPassword: false, displayName: u.username, bio: null, roles: ['reader'], permissions: [], isAuthor: false, lastLoginAt: null, ...u };
      users.set(id, f); return f;
    },
    async findUserByIdentifier(identifier) {
      for (const u of users.values()) if (u.username === identifier || u.email?.toLowerCase() === identifier) return { id: u.id, email: u.email, username: u.username, password: u.password, status: u.status, mustResetPassword: u.mustResetPassword, displayName: u.displayName };
      return null;
    },
    async registerUser(i) {
      for (const u of users.values()) {
        if (u.username === i.username) throw conflict('Este nome de utilizador já está em uso.', { field: 'username' });
        if (u.email?.toLowerCase() === i.email) throw conflict('Este email já está registado.', { field: 'email' });
      }
      const u = repo.addUser({ username: i.username, email: i.email, displayName: i.displayName, password: i.password, roles: i.accountType === 'author' ? ['reader', 'author'] : ['reader'], isAuthor: i.accountType === 'author' });
      return { id: u.id };
    },
    async createSession(i) {
      const id = `sess-${sessions.size + 1}`; const u = users.get(i.userId)!;
      sessions.set(byHash(i.tokenHash), { client: i.client, rec: { id, userId: u.id, username: u.username, userStatus: u.status, createdAt: clock.now, lastSeenAt: clock.now, expiresAt: i.expiresAt, revokedAt: null, roles: u.roles, permissions: u.permissions } });
      return { id };
    },
    async findSession(h) {
      const s = sessions.get(byHash(h)); if (!s) return null;
      const u = users.get(s.rec.userId)!; return { ...s.rec, userStatus: u.status, roles: u.roles, permissions: u.permissions };
    },
    async touchSession(id, at) { state.touches++; for (const s of sessions.values()) if (s.rec.id === id) s.rec.lastSeenAt = at; },
    async revokeSession(id) { for (const s of sessions.values()) if (s.rec.id === id && !s.rec.revokedAt) s.rec.revokedAt = clock.now; },
    async revokeAllSessions(userId) { let c = 0; for (const s of sessions.values()) if (s.rec.userId === userId && !s.rec.revokedAt) { s.rec.revokedAt = clock.now; c++; } return c; },
    async updatePassword(userId, p) { const u = users.get(userId)!; u.password = p; u.mustResetPassword = false; },
    async markLogin(userId, at) { users.get(userId)!.lastLoginAt = at; },
    async getMe(userId) { const u = users.get(userId); return u ? { id: u.id, username: u.username, email: u.email, emailVerified: false, displayName: u.displayName, bio: u.bio, isAuthor: u.isAuthor } : null; },
  };
  return repo;
}

export interface FakeHasher extends PasswordHasher { dummyCalls: number; hashCalls: number }
export function createFakeHasher(): FakeHasher {
  const h: FakeHasher = {
    dummyCalls: 0, hashCalls: 0,
    async hash(pw) { h.hashCalls++; return { hash: `argon2id:${pw}`, algo: 'argon2id' }; },
    async verify(s: StoredPassword, pw) {
      if (s.algo === 'bcrypt') { const ok = s.hash === `bcrypt:${pw}`; return { ok, needsRehash: ok }; }
      return { ok: s.hash === `argon2id:${pw}`, needsRehash: false };
    },
    async verifyDummy() { h.dummyCalls++; },
  };
  return h;
}
