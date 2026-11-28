// Política de passwords + hashing (Argon2id; verifica bcrypt legado e pede reescrita).
// As bibliotecas nativas são carregadas dinamicamente; createPasswordHasherFrom() aceita-as por injeção (testável).
export type PasswordAlgo = 'argon2id' | 'bcrypt';
export interface StoredPassword { hash: string; algo: PasswordAlgo }
export interface Argon2Params { memoryKiB: number; timeCost: number; parallelism: number }
export interface PasswordHasher {
  hash(password: string): Promise<StoredPassword>;
  verify(stored: StoredPassword, password: string): Promise<{ ok: boolean; needsRehash: boolean }>;
  /** Gasta o mesmo tempo de uma verificação real: login de conta inexistente não é distinguível por latência. */
  verifyDummy(password: string): Promise<void>;
}

export { checkPasswordPolicy, MAX_PASSWORD_LENGTH } from '@criativoao/shared';
export type { PolicyContext } from '@criativoao/shared';
import { MAX_PASSWORD_LENGTH } from '@criativoao/shared';

export function parseArgon2Params(hash: string): Argon2Params | null {
  const m = /^\$argon2id\$v=\d+\$m=(\d+),t=(\d+),p=(\d+)\$/.exec(hash);
  return m ? { memoryKiB: Number(m[1]), timeCost: Number(m[2]), parallelism: Number(m[3]) } : null;
}

export interface Argon2Lib { Algorithm: { Argon2id: number }; hash(pw: string, o: { algorithm: number; memoryCost: number; timeCost: number; parallelism: number }): Promise<string>; verify(hash: string, pw: string): Promise<boolean> }
export interface BcryptLib { compare(pw: string, hash: string): Promise<boolean> }

export function createPasswordHasherFrom(libs: { argon2: Argon2Lib; bcrypt: BcryptLib }, params: Argon2Params): PasswordHasher {
  const { argon2, bcrypt } = libs;
  const hashArgon = (pw: string) => argon2.hash(pw, { algorithm: argon2.Algorithm.Argon2id, memoryCost: params.memoryKiB, timeCost: params.timeCost, parallelism: params.parallelism });
  let dummy: Promise<string> | undefined;
  return {
    async hash(password) { return { hash: await hashArgon(password), algo: 'argon2id' }; },
    async verify(stored, password) {
      if (password.length > MAX_PASSWORD_LENGTH) return { ok: false, needsRehash: false };
      if (stored.algo === 'bcrypt') {
        const ok = await bcrypt.compare(password, stored.hash).catch(() => false);
        return { ok, needsRehash: ok }; // bcrypt legado => reescrever como argon2id no 1.º login
      }
      const ok = await argon2.verify(stored.hash, password).catch(() => false);
      const p = parseArgon2Params(stored.hash);
      const weaker = !p || p.memoryKiB < params.memoryKiB || p.timeCost < params.timeCost || p.parallelism !== params.parallelism;
      return { ok, needsRehash: ok && weaker };
    },
    async verifyDummy(password) {
      dummy ??= hashArgon('dummy-password-for-timing-equalisation');
      await argon2.verify(await dummy, password.slice(0, MAX_PASSWORD_LENGTH)).catch(() => false);
    },
  };
}

export async function createPasswordHasher(params: Argon2Params): Promise<PasswordHasher> {
  const a = (await import('@node-rs/argon2')) as unknown as Argon2Lib;
  const b = (await import('bcryptjs')) as unknown as { default?: BcryptLib } & Partial<BcryptLib>;
  const bcrypt = (b.default ?? b) as BcryptLib;
  if (typeof a.hash !== 'function' || typeof bcrypt.compare !== 'function') throw new Error('Pacotes @node-rs/argon2 / bcryptjs não encontrados: execute npm install.');
  return createPasswordHasherFrom({ argon2: a, bcrypt }, params);
}
