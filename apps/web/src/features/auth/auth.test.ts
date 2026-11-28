import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ApiError } from '@criativoao/shared';
import type { MeDto } from '@criativoao/shared';
import { NETWORK_DOWN, SERVICE_DOWN, authReducer, loadSession } from './auth-state';
import type { AuthState } from './auth-state';
import { COOKIES_BLOCKED, describeApiError, performLogin, performLogout, performRegister } from './auth-actions';
import { reader } from '@/test-utils/fixtures';

type Api = Parameters<typeof loadSession>[0];
interface Script { me?: () => Promise<MeDto>; login?: () => Promise<unknown>; register?: () => Promise<unknown>; logout?: () => Promise<unknown>; logoutAll?: () => Promise<unknown> }
function fakeApi(s: Script = {}) {
  const calls: Array<{ fn: string; arg?: unknown }> = [];
  const api = { auth: {
    me: async () => { calls.push({ fn: 'me' }); return (s.me ?? (async () => reader))(); },
    login: async (b: unknown) => { calls.push({ fn: 'login', arg: b }); return (s.login ?? (async () => ({ userId: 'u1' })))(); },
    register: async (b: unknown) => { calls.push({ fn: 'register', arg: b }); return (s.register ?? (async () => ({ userId: 'u1' })))(); },
    logout: async () => { calls.push({ fn: 'logout' }); return (s.logout ?? (async () => ({ loggedOut: true })))(); },
    logoutAll: async () => { calls.push({ fn: 'logoutAll' }); return (s.logoutAll ?? (async () => ({ sessionsRevoked: 2 })))(); },
  } } as unknown as Api;
  return { api, calls };
}
const err = (status: number, code: ApiError['code'], message = 'm', details?: unknown, rid?: string) => new ApiError(status, code, message, details, rid);
const goodReg = { email: 'Ana@Example.ao', username: 'Ana_Silva', displayName: ' Ana  Silva ', password: 'Frase-Longa-Segura-1', accountType: 'author' as const };

test('reducer: transições de estado da sessão', () => {
  let s: AuthState = { status: 'loading' };
  s = authReducer(s, { type: 'loaded', user: reader }); assert.deepEqual(s, { status: 'authenticated', user: reader });
  s = authReducer(s, { type: 'anonymous' }); assert.deepEqual(s, { status: 'anonymous' });
  s = authReducer(s, { type: 'failed', message: 'x' }); assert.deepEqual(s, { status: 'error', message: 'x' });
  s = authReducer(s, { type: 'retry' }); assert.deepEqual(s, { status: 'loading' });
});
test('loadSession: 200 => autenticado; 401 => anónimo (normal); rede/5xx => erro recuperável (nunca finge "sem sessão")', async () => {
  assert.deepEqual(await loadSession(fakeApi().api), { type: 'loaded', user: reader });
  assert.deepEqual(await loadSession(fakeApi({ me: async () => { throw err(401, 'unauthenticated'); } }).api), { type: 'anonymous' });
  assert.deepEqual(await loadSession(fakeApi({ me: async () => { throw new ApiError(0, 'network_error', 'Sem ligação.'); } }).api), { type: 'failed', message: 'Sem ligação.' });
  assert.deepEqual(await loadSession(fakeApi({ me: async () => { throw err(500, 'internal_error'); } }).api), { type: 'failed', message: SERVICE_DOWN });
  assert.deepEqual(await loadSession(fakeApi({ me: async () => { throw new TypeError('x'); } }).api), { type: 'failed', message: NETWORK_DOWN });
});
test('describeApiError: mensagens em português para cada caso', () => {
  assert.match(describeApiError(err(401, 'unauthenticated'), 'login'), /incorretos/); assert.match(describeApiError(err(401, 'unauthenticated'), 'session'), /sessão terminou/);
  assert.match(describeApiError(err(403, 'forbidden'), 'login'), /suspensa/); assert.equal(describeApiError(err(409, 'conflict', 'Este email já está registado.'), 'register'), 'Este email já está registado.');
  assert.match(describeApiError(err(429, 'rate_limited', 'x', { retryAfterSeconds: 61 }), 'login'), /2 minutos/); assert.match(describeApiError(err(429, 'rate_limited', 'x', { retryAfterSeconds: 5 }), 'login'), /1 minuto\./);
  assert.match(describeApiError(err(429, 'rate_limited'), 'login'), /1 minuto/);
  assert.match(describeApiError(err(500, 'internal_error', 'x', undefined, 'req-9'), 'login'), /ref\. req-9/); assert.doesNotMatch(describeApiError(err(503, 'storage_not_configured', 'segredo'), 'login'), /segredo/);
  assert.equal(describeApiError(new ApiError(0, 'timeout', 'Demorou demasiado.'), 'login'), 'Demorou demasiado.'); assert.equal(describeApiError(new Error('x'), 'login'), NETWORK_DOWN);
});
test('login: validação no cliente NÃO chama a API; sucesso chama login e depois /me', async () => {
  const bad = fakeApi(); assert.deepEqual(await performLogin(bad.api, { identifier: ' ', password: '' }), { ok: false, fieldErrors: { identifier: 'Indique o seu email ou nome de utilizador.', password: 'Indique a sua password.' } }); assert.equal(bad.calls.length, 0);
  const ok = fakeApi(); const r = await performLogin(ok.api, { identifier: ' ana ', password: 'x' });
  assert.deepEqual(r, { ok: true, user: reader }); assert.deepEqual(ok.calls.map((c) => c.fn), ['login', 'me']); assert.deepEqual(ok.calls[0]!.arg, { identifier: 'ana', password: 'x' });
});
test('login: credenciais erradas (401), conta suspensa (403), limite (429), rede', async () => {
  const run = (e: unknown) => performLogin(fakeApi({ login: async () => { throw e; } }).api, { identifier: 'a', password: 'b' });
  assert.match((await run(err(401, 'unauthenticated')) as { formError: string }).formError, /incorretos/); assert.match((await run(err(403, 'forbidden')) as { formError: string }).formError, /suspensa/);
  assert.match((await run(err(429, 'rate_limited', 'x', { retryAfterSeconds: 900 })) as { formError: string }).formError, /15 minutos/); assert.match((await run(new ApiError(0, 'network_error', 'Sem ligação.')) as { formError: string }).formError, /Sem ligação/);
  const r = await run(err(401, 'unauthenticated')); assert.equal(r.ok, false);
});
test('login aceite mas /me falha (cookies bloqueados / domínios diferentes) => explica o problema em vez de falhar em silêncio', async () => {
  const r = await performLogin(fakeApi({ me: async () => { throw err(401, 'unauthenticated'); } }).api, { identifier: 'a', password: 'b' });
  assert.deepEqual(r, { ok: false, fieldErrors: {}, formError: COOKIES_BLOCKED });
});
test('registo: valida tudo antes de chamar a API; envia dados NORMALIZADOS; escritor e leitor', async () => {
  const bad = fakeApi(); const r0 = await performRegister(bad.api, { ...goodReg, email: 'x', password: 'curta', accountType: '' }); assert.equal(bad.calls.length, 0); assert.ok(!r0.ok && r0.fieldErrors['email'] && r0.fieldErrors['password'] && r0.fieldErrors['accountType']);
  const ok = fakeApi(); const r = await performRegister(ok.api, goodReg); assert.ok(r.ok);
  assert.deepEqual(ok.calls[0], { fn: 'register', arg: { email: 'ana@example.ao', username: 'ana_silva', displayName: 'Ana Silva', password: 'Frase-Longa-Segura-1', accountType: 'author' } }); assert.deepEqual(ok.calls.map((c) => c.fn), ['register', 'me']);
});
test('registo: conflito de email/username aparece junto ao campo (sem aviso geral); outros erros no aviso geral', async () => {
  const conflict = await performRegister(fakeApi({ register: async () => { throw err(409, 'conflict', 'Este email já está registado.', { field: 'email' }); } }).api, goodReg);
  assert.deepEqual(conflict, { ok: false, fieldErrors: { email: 'Este email já está registado.' } });
  const server400 = await performRegister(fakeApi({ register: async () => { throw err(400, 'validation_error', 'Dados inválidos.', { username: 'Este nome de utilizador está reservado.' }); } }).api, goodReg);
  assert.deepEqual(server400, { ok: false, fieldErrors: { username: 'Este nome de utilizador está reservado.' } });
  const limited = await performRegister(fakeApi({ register: async () => { throw err(429, 'rate_limited', 'x', { retryAfterSeconds: 3600 }); } }).api, goodReg);
  assert.ok(!limited.ok && limited.formError?.includes('60 minutos') && Object.keys(limited.fieldErrors).length === 0);
  const down = await performRegister(fakeApi({ register: async () => { throw new ApiError(0, 'network_error', 'Sem ligação.'); } }).api, goodReg); assert.ok(!down.ok && down.formError === 'Sem ligação.');
});
test('logout: 401 conta como sucesso (sessão já não existia); falha de rede NÃO (o utilizador continuaria autenticado)', async () => {
  assert.deepEqual(await performLogout(fakeApi().api), { ok: true }); assert.deepEqual(await performLogout(fakeApi().api, true), { ok: true });
  assert.deepEqual(await performLogout(fakeApi({ logout: async () => { throw err(401, 'unauthenticated'); } }).api), { ok: true });
  const r = await performLogout(fakeApi({ logout: async () => { throw new ApiError(0, 'network_error', 'Sem ligação.'); } }).api); assert.deepEqual(r, { ok: false, message: 'Sem ligação.' });
  const all = fakeApi(); await performLogout(all.api, true); assert.deepEqual(all.calls.map((c) => c.fn), ['logoutAll']);
});
