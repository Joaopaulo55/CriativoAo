// Acesso a dados da autenticação (SQL parametrizado). NÃO EXECUTADO: precisa de PostgreSQL real
// (testes de integração em test/integration/, que só correm com DATABASE_URL).
import { isIP } from 'node:net';
import { conflict } from '../../lib/errors.ts';
import type { Db } from '../../lib/db.ts';
import type { StoredPassword } from '../../lib/passwords.ts';
import type { AccountType } from './auth.validate.ts';

export interface UserRecord { id: string; email: string | null; username: string; password: StoredPassword | null; status: string; mustResetPassword: boolean; displayName: string }
export interface SessionRecord {
  id: string; userId: string; username: string; userStatus: string; createdAt: Date; lastSeenAt: Date; expiresAt: Date; revokedAt: Date | null;
  roles: string[]; permissions: string[];
}
export interface MeRecord { id: string; username: string; email: string | null; emailVerified: boolean; displayName: string; bio: string | null; isAuthor: boolean }
export type ClientKind = 'web' | 'android' | 'ios';

export interface AuthRepo {
  findUserByIdentifier(identifier: string): Promise<UserRecord | null>;
  registerUser(i: { email: string; username: string; displayName: string; password: StoredPassword; accountType: AccountType }): Promise<{ id: string }>;
  createSession(i: { userId: string; tokenHash: Buffer; client: ClientKind; userAgent: string | null; ip: string | null; expiresAt: Date }): Promise<{ id: string }>;
  findSession(tokenHash: Buffer): Promise<SessionRecord | null>;
  touchSession(id: string, at: Date): Promise<void>;
  revokeSession(id: string): Promise<void>;
  revokeAllSessions(userId: string): Promise<number>;
  updatePassword(userId: string, p: StoredPassword): Promise<void>;
  markLogin(userId: string, at: Date): Promise<void>;
  getMe(userId: string): Promise<MeRecord | null>;
}

interface PgError { code?: string; constraint?: string }

export function createAuthRepo(db: Db): AuthRepo {
  return {
    async findUserByIdentifier(identifier) {
      const r = await db.query<{ id: string; email: string | null; username: string; password_hash: string | null; password_algo: 'argon2id' | 'bcrypt' | null; status: string; must_reset_password: boolean; display_name: string | null }>(
        `SELECT u.id, u.email, u.username, u.password_hash, u.password_algo, u.status, u.must_reset_password, p.display_name
           FROM users u LEFT JOIN user_profiles p ON p.user_id = u.id
          WHERE u.deleted_at IS NULL AND (u.username = $1 OR lower(u.email) = $1) LIMIT 1`, [identifier]);
      const u = r.rows[0];
      if (!u) return null;
      return { id: u.id, email: u.email, username: u.username, status: u.status, mustResetPassword: u.must_reset_password, displayName: u.display_name ?? u.username,
        password: u.password_hash && u.password_algo ? { hash: u.password_hash, algo: u.password_algo } : null };
    },

    async registerUser(i) {
      try {
        return await db.tx(async (q) => {
          const u = await q.query<{ id: string }>('INSERT INTO users (email, username, password_hash, password_algo) VALUES ($1, $2, $3, $4) RETURNING id', [i.email, i.username, i.password.hash, i.password.algo]);
          const id = u.rows[0]!.id;
          await q.query('INSERT INTO user_profiles (user_id, display_name) VALUES ($1, $2)', [id, i.displayName]);
          await q.query("INSERT INTO user_roles (user_id, role_key) VALUES ($1, 'reader')", [id]);
          if (i.accountType === 'author') {
            await q.query('INSERT INTO author_profiles (user_id) VALUES ($1)', [id]);
            await q.query("INSERT INTO user_roles (user_id, role_key) VALUES ($1, 'author')", [id]);
          }
          return { id };
        });
      } catch (e) {
        const err = e as PgError;
        if (err.code === '23505') {
          if (err.constraint === 'users_username_uq') throw conflict('Este nome de utilizador já está em uso.', { field: 'username' });
          if (err.constraint === 'users_email_lower_uq') throw conflict('Este email já está registado.', { field: 'email' });
          throw conflict('Conta já existente.');
        }
        throw e;
      }
    },

    async createSession(i) {
      const r = await db.query<{ id: string }>(
        'INSERT INTO sessions (user_id, token_hash, client, user_agent, ip, expires_at) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id',
        [i.userId, i.tokenHash, i.client, i.userAgent?.slice(0, 300) ?? null, i.ip && isIP(i.ip) ? i.ip : null, i.expiresAt]);
      return { id: r.rows[0]!.id };
    },

    async findSession(tokenHash) {
      const r = await db.query<{ id: string; user_id: string; username: string; status: string; created_at: Date; last_seen_at: Date; expires_at: Date; revoked_at: Date | null; roles: string[]; permissions: string[] }>(
        `SELECT s.id, s.user_id, u.username, u.status, s.created_at, s.last_seen_at, s.expires_at, s.revoked_at,
                COALESCE(array_agg(DISTINCT ur.role_key) FILTER (WHERE ur.role_key IS NOT NULL), '{}') AS roles,
                COALESCE(array_agg(DISTINCT rp.permission_key) FILTER (WHERE rp.permission_key IS NOT NULL), '{}') AS permissions
           FROM sessions s
           JOIN users u ON u.id = s.user_id AND u.deleted_at IS NULL
           LEFT JOIN user_roles ur ON ur.user_id = u.id
           LEFT JOIN role_permissions rp ON rp.role_key = ur.role_key
          WHERE s.token_hash = $1
          GROUP BY s.id, u.id`, [tokenHash]);
      const s = r.rows[0];
      if (!s) return null;
      return { id: s.id, userId: s.user_id, username: s.username, userStatus: s.status, createdAt: s.created_at, lastSeenAt: s.last_seen_at, expiresAt: s.expires_at, revokedAt: s.revoked_at, roles: s.roles, permissions: s.permissions };
    },

    async touchSession(id, at) { await db.query('UPDATE sessions SET last_seen_at = $2 WHERE id = $1', [id, at]); },
    async revokeSession(id) { await db.query('UPDATE sessions SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL', [id]); },
    async revokeAllSessions(userId) { const r = await db.query('UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [userId]); return r.rowCount ?? 0; },
    async updatePassword(userId, p) { await db.query('UPDATE users SET password_hash = $2, password_algo = $3, must_reset_password = false WHERE id = $1', [userId, p.hash, p.algo]); },
    async markLogin(userId, at) { await db.query('UPDATE users SET last_login_at = $2 WHERE id = $1', [userId, at]); },

    async getMe(userId) {
      const r = await db.query<{ id: string; username: string; email: string | null; email_verified_at: Date | null; display_name: string | null; bio: string | null; is_author: boolean }>(
        `SELECT u.id, u.username, u.email, u.email_verified_at, p.display_name, p.bio, (a.user_id IS NOT NULL) AS is_author
           FROM users u LEFT JOIN user_profiles p ON p.user_id = u.id LEFT JOIN author_profiles a ON a.user_id = u.id
          WHERE u.id = $1 AND u.deleted_at IS NULL`, [userId]);
      const u = r.rows[0];
      return u ? { id: u.id, username: u.username, email: u.email, emailVerified: u.email_verified_at !== null, displayName: u.display_name ?? u.username, bio: u.bio, isAuthor: u.is_author } : null;
    },
  };
}
