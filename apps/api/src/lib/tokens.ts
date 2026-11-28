// Tokens de sessão opacos + cookies. O token em claro só existe no cliente; na BD guarda-se o SHA-256.
import { createHash, createHmac, randomBytes } from 'node:crypto';

export const generateSessionToken = (): string => randomBytes(32).toString('base64url'); // 43 caracteres
export const hashToken = (token: string): Buffer => createHash('sha256').update(token).digest();
/** Evita ir à BD com lixo: só tokens com o formato exato que geramos. */
export const isPlausibleToken = (t: string): boolean => /^[A-Za-z0-9_-]{43}$/.test(t);

export function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i <= 0) continue;
    const k = part.slice(0, i).trim();
    if (!k) continue;
    let v = part.slice(i + 1).trim();
    if (v.startsWith('"') && v.endsWith('"') && v.length >= 2) v = v.slice(1, -1);
    if (!(k in out)) out[k] = v; // o primeiro ganha (evita sobreposição por cookies duplicados)
  }
  return out;
}

export interface CookieOptions { maxAgeSeconds?: number; domain?: string | undefined; secure: boolean; sameSite?: 'Lax' | 'Strict' | 'None'; httpOnly?: boolean; path?: string }

export function serializeCookie(name: string, value: string, o: CookieOptions): string {
  if (!/^[A-Za-z0-9_-]{3,64}$/.test(name)) throw new Error('nome de cookie inválido');
  if (!/^[A-Za-z0-9._~-]*$/.test(value)) throw new Error('valor de cookie inválido'); // impede injeção de cabeçalhos
  if (o.domain !== undefined && !/^\.?[A-Za-z0-9.-]+$/.test(o.domain)) throw new Error('domínio de cookie inválido');
  const parts = [`${name}=${value}`, `Path=${o.path ?? '/'}`];
  if (o.maxAgeSeconds !== undefined) { parts.push(`Max-Age=${Math.floor(o.maxAgeSeconds)}`); if (o.maxAgeSeconds <= 0) parts.push('Expires=Thu, 01 Jan 1970 00:00:00 GMT'); }
  if (o.domain) parts.push(`Domain=${o.domain}`);
  if (o.httpOnly !== false) parts.push('HttpOnly');
  if (o.secure) parts.push('Secure');
  parts.push(`SameSite=${o.sameSite ?? 'Lax'}`);
  return parts.join('; ');
}
export const clearCookie = (name: string, o: { domain?: string | undefined; secure: boolean }) => serializeCookie(name, '', { ...o, maxAgeSeconds: 0 });

export interface Credentials { token: string; via: 'cookie' | 'bearer' }
/** Bearer (clientes nativos) tem prioridade sobre cookie (web). */
export function extractCredentials(headers: Record<string, string | undefined>, cookieName: string): Credentials | null {
  const auth = headers['authorization'];
  if (auth) {
    const m = /^Bearer ([A-Za-z0-9_-]+)$/.exec(auth.trim());
    if (m) return { token: m[1]!, via: 'bearer' };
    return null; // cabeçalho Authorization malformado: não cair para o cookie silenciosamente
  }
  const c = parseCookies(headers['cookie'])[cookieName];
  return c ? { token: c, via: 'cookie' } : null;
}

/** Chave de visualização deduplicada: HMAC com sal secreto; nunca guarda IP/User-Agent em claro. */
export const viewerKey = (salt: string, userId: string | null, ip: string, userAgent: string): Buffer =>
  createHmac('sha256', salt).update(userId ? `u:${userId}` : `a:${ip}|${userAgent}`).digest();
