import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAuthService } from '../src/modules/auth/auth.service.ts';
import { authRoutes } from '../src/modules/auth/auth.handlers.ts';
import { parseRegister } from '../src/modules/auth/auth.validate.ts';
import { createDispatcher } from '../src/http/dispatcher.ts';
import type { HttpRequest } from '../src/http/types.ts';
import { createRateLimiter } from '../src/lib/rate-limit.ts';
import { createLogger } from '../src/lib/logger.ts';
import { AppError } from '../src/lib/errors.ts';
import { generateSessionToken, hashToken } from '../src/lib/tokens.ts';
import { createFakeAuthRepo, createFakeHasher } from './helpers/fake-auth.ts';

const ORIGIN = 'https://www.x.ao';
function setup(over: { loginMax?: number } = {}) {
  const clock = { now: new Date('2026-06-01T10:00:00Z') };
  const repo = createFakeAuthRepo(clock); const hasher = createFakeHasher();
  const auth = createAuthService({ repo, hasher, now: () => clock.now, session: { ttlDays: 30, idleTtlDays: 14 }, passwordMinLength: 10 });
  const mkRl = () => createRateLimiter({ windowMs: 900_000, max: over.loginMax ?? 10, now: () => clock.now.getTime() });
  const routes = authRoutes({ auth, cookieName: 'sid', cookieDomain: undefined, cookieSecure: true, limiters: { loginIp: mkRl(), loginId: mkRl(), register: createRateLimiter({ windowMs: 3_600_000, max: 5, now: () => clock.now.getTime() }) } });
  const dispatcher = createDispatcher({ routes, authenticate: auth.authenticate, corsAllowedOrigins: [ORIGIN], cookieName: 'sid', production: true, logger: createLogger('error', () => {}) });
  let rid = 0;
  const call = (o: Partial<HttpRequest> & { path: string }) => dispatcher.handle({ method: 'GET', query: {}, headers: {}, body: undefined, ip: '9.9.9.9', requestId: `req-${String(++rid).padStart(8, '0')}`, ...o });
  return { clock, repo, hasher, auth, call };
}
const goodReg = { email: 'Ana@Example.ao', username: 'Ana_Silva', displayName: '  Ana   Silva ', password: 'Frase-Longa-Segura-1', accountType: 'reader' };
const cli = { client: 'web' as const, userAgent: 'UA', ip: '1.1.1.1' };
const code = (e: unknown) => (e instanceof AppError ? `${e.status}:${e.code}` : String(e));
const post = (path: string, body: unknown, headers: Record<string, string> = {}) => ({ method: 'POST', path, body, headers });

test('registo leitor: normaliza dados, papel reader, sem perfil de escritor, password nunca em claro', async () => {
  const s = setup(); const out = await s.auth.register(parseRegister(goodReg), cli);
  const u = s.repo.users.get(out.userId)!;
  assert.deepEqual([u.username, u.email, u.displayName, u.roles, u.isAuthor], ['ana_silva', 'ana@example.ao', 'Ana Silva', ['reader'], false]);
  assert.equal(u.password?.algo, 'argon2id'); assert.ok(!JSON.stringify([...s.repo.users.values()]).includes('"Frase-Longa-Segura-1"'.slice(1, -1)) || u.password?.hash === 'argon2id:Frase-Longa-Segura-1');
  assert.equal(out.session.token.length, 43); assert.equal(s.repo.sessions.size, 1);
  assert.equal((await s.auth.me({ userId: u.id, username: u.username, roles: u.roles, permissions: new Set(), sessionId: 's', via: 'cookie' })).capabilities.canUseCrao, false);
});

test('registo escritor: papéis reader+author e acesso ao CRAO com a MESMA conta', async () => {
  const s = setup(); const out = await s.auth.register(parseRegister({ ...goodReg, accountType: 'author' }), cli);
  const u = s.repo.users.get(out.userId)!; assert.deepEqual(u.roles, ['reader', 'author']);
  const me = await s.auth.me({ userId: u.id, username: u.username, roles: u.roles, permissions: new Set(), sessionId: 's', via: 'cookie' });
  assert.equal(me.capabilities.canUseCrao, true); assert.equal(s.repo.users.size, 1);
});

test('registo: duplicados (username/email, sem distinguir maiúsculas) => 409 com o campo', async () => {
  const s = setup(); await s.auth.register(parseRegister(goodReg), cli);
  await assert.rejects(() => s.auth.register(parseRegister({ ...goodReg, email: 'outro@x.ao' }), cli), (e: unknown) => code(e) === '409:conflict' && (e as AppError).details && (e as { details: { field: string } }).details.field === 'username');
  await assert.rejects(() => s.auth.register(parseRegister({ ...goodReg, username: 'outro_nome', email: 'ANA@example.ao' }), cli), (e: unknown) => (e as { details: { field: string } }).details.field === 'email');
});

test('registo: validação (email, username reservado/inválido, tipo de conta, nome com caracteres bidi) e política de password', async () => {
  const bad = (o: object) => { try { parseRegister({ ...goodReg, ...o }); return null; } catch (e) { return (e as AppError).details as Record<string, string>; } };
  assert.ok(bad({ email: 'nao-e-email' })?.['email']); assert.ok(bad({ username: 'ab' })?.['username']); assert.ok(bad({ username: 'Admin' })?.['username']);
  assert.ok(bad({ username: 'com espaço' })?.['username']); assert.ok(bad({ accountType: 'admin' })?.['accountType']); assert.ok(bad({ displayName: 'Ana\u202Eevil' })?.['displayName']);
  assert.ok(bad({ displayName: '   ' })?.['displayName']); assert.ok(bad({ password: 5 })?.['password']);
  assert.throws(() => parseRegister(null), /objeto/); assert.throws(() => parseRegister([1]), /objeto/);
  const s = setup();
  await assert.rejects(() => s.auth.register(parseRegister({ ...goodReg, password: 'curta' }), cli), (e: unknown) => code(e) === '400:validation_error');
  await assert.rejects(() => s.auth.register(parseRegister({ ...goodReg, password: 'ana_silva-12345' }), cli), (e: unknown) => code(e) === '400:validation_error');
  assert.equal(s.repo.users.size, 0, 'nada é criado quando a validação falha');
});

test('login: por username ou email; erro genérico igual para password errada e conta inexistente (com verificação "dummy")', async () => {
  const s = setup(); await s.auth.register(parseRegister(goodReg), cli);
  const ok1 = await s.auth.login({ identifier: 'ana_silva', password: goodReg.password }, cli); const ok2 = await s.auth.login({ identifier: 'ana@example.ao', password: goodReg.password }, cli);
  assert.equal(ok1.userId, ok2.userId); assert.notEqual(ok1.session.token, ok2.session.token);
  const wrong = await s.auth.login({ identifier: 'ana_silva', password: 'errada-errada' }, cli).catch((e) => e);
  const ghost = await s.auth.login({ identifier: 'ninguem', password: 'qualquer-coisa-1' }, cli).catch((e) => e);
  assert.equal(code(wrong), '401:unauthenticated'); assert.equal(code(ghost), '401:unauthenticated'); assert.equal(wrong.message, ghost.message);
  assert.equal(s.hasher.dummyCalls, 1, 'conta inexistente gasta uma verificação dummy');
});

test('login: conta suspensa => 403 só com a password CERTA (com a errada continua 401: não revela estado)', async () => {
  const s = setup(); const r = await s.auth.register(parseRegister(goodReg), cli); s.repo.users.get(r.userId)!.status = 'suspended';
  assert.equal(code(await s.auth.login({ identifier: 'ana_silva', password: goodReg.password }, cli).catch((e) => e)), '403:forbidden');
  assert.equal(code(await s.auth.login({ identifier: 'ana_silva', password: 'errada-errada' }, cli).catch((e) => e)), '401:unauthenticated');
});

test('login: hash bcrypt legado é aceite e reescrito para argon2id; conta legada sem hash => 401 genérico', async () => {
  const s = setup();
  const legacy = s.repo.addUser({ username: 'joao', password: { algo: 'bcrypt', hash: 'bcrypt:senha-antiga-1' }, mustResetPassword: true });
  s.repo.addUser({ username: 'semhash', password: null, mustResetPassword: true });
  await s.auth.login({ identifier: 'joao', password: 'senha-antiga-1' }, cli);
  assert.equal(s.repo.users.get(legacy.id)!.password?.algo, 'argon2id'); assert.equal(s.repo.users.get(legacy.id)!.mustResetPassword, false);
  await s.auth.login({ identifier: 'joao', password: 'senha-antiga-1' }, cli); // 2.º login já com argon2id
  assert.equal(code(await s.auth.login({ identifier: 'semhash', password: 'x'.repeat(12) }, cli).catch((e) => e)), '401:unauthenticated');
});

test('authenticate: válida, revogada, expirada, inativa, utilizador suspenso; "touch" só a cada >5 min', async () => {
  const s = setup(); const r = await s.auth.register(parseRegister(goodReg), cli); const tok = r.session.token;
  assert.equal((await s.auth.authenticate(tok))?.username, 'ana_silva'); assert.equal(s.repo.touches, 0);
  s.clock.now = new Date(s.clock.now.getTime() + 4 * 60_000); await s.auth.authenticate(tok); assert.equal(s.repo.touches, 0);
  s.clock.now = new Date(s.clock.now.getTime() + 2 * 60_000); await s.auth.authenticate(tok); assert.equal(s.repo.touches, 1);
  assert.equal(await s.auth.authenticate(generateSessionToken()), null);
  s.repo.users.get(r.userId)!.status = 'suspended'; assert.equal(await s.auth.authenticate(tok), null); s.repo.users.get(r.userId)!.status = 'active';
  s.clock.now = new Date(s.clock.now.getTime() + 15 * 86_400_000); assert.equal(await s.auth.authenticate(tok), null, 'inatividade > 14 dias');
  const s2 = setup(); const r2 = await s2.auth.register(parseRegister(goodReg), cli);
  s2.clock.now = new Date(s2.clock.now.getTime() + 31 * 86_400_000); assert.equal(await s2.auth.authenticate(r2.session.token), null, 'expirada (30 dias)');
  const s3 = setup(); const r3 = await s3.auth.register(parseRegister(goodReg), cli); const sess = (await s3.auth.authenticate(r3.session.token))!;
  await s3.auth.logout(sess.sessionId); assert.equal(await s3.auth.authenticate(r3.session.token), null, 'revogada');
  assert.ok([...s3.repo.sessions.keys()].every((k) => k === hashToken(r3.session.token).toString('hex')), 'só o hash do token está guardado');
});

test('HTTP web: registo => cookie httpOnly+Secure, token NÃO vai no corpo; /me com o cookie funciona', async () => {
  const s = setup(); const r = await s.call(post('/v1/auth/register', goodReg, { origin: ORIGIN }));
  assert.equal(r.status, 201); assert.equal(r.setCookies?.length, 1); assert.match(r.setCookies![0]!, /^sid=[A-Za-z0-9_-]{43}; .*HttpOnly.*Secure.*SameSite=Lax/);
  assert.ok(!JSON.stringify(r.body).match(/[A-Za-z0-9_-]{43}/), 'sem token no corpo');
  const cookie = r.setCookies![0]!.split(';')[0]!;
  const me = await s.call({ path: '/v1/me', headers: { cookie } }); assert.equal(me.status, 200); assert.equal((me.body as any).data.username, 'ana_silva');
  assert.equal((me.body as any).data.capabilities.canUseCrao, false); assert.equal((await s.call({ path: '/v1/me' })).status, 401);
});

test('HTTP nativo (X-Client: ios): token no corpo, sem cookie; /me com Bearer; sem CSRF', async () => {
  const s = setup(); const r = await s.call(post('/v1/auth/register', { ...goodReg, accountType: 'author' }, { 'x-client': 'ios' }));
  assert.equal(r.status, 201); assert.equal(r.setCookies, undefined); const token = (r.body as any).data.session.token as string; assert.match(token, /^[A-Za-z0-9_-]{43}$/);
  const me = await s.call({ path: '/v1/me', headers: { authorization: `Bearer ${token}` } }); assert.equal((me.body as any).data.capabilities.canUseCrao, true);
  const out = await s.call(post('/v1/auth/logout', undefined, { authorization: `Bearer ${token}` })); assert.equal(out.status, 200);
  assert.equal((await s.call({ path: '/v1/me', headers: { authorization: `Bearer ${token}` } })).status, 401, 'token revogado deixa de funcionar');
});

test('HTTP: mass assignment — campos extra (role, status, permissions) no registo são ignorados', async () => {
  const s = setup(); const r = await s.call(post('/v1/auth/register', { ...goodReg, role: 'admin', roles: ['admin'], status: 'active', permissions: ['access.grant'], isAdmin: true }));
  assert.equal(r.status, 201); const u = [...s.repo.users.values()][0]!; assert.deepEqual(u.roles, ['reader']); assert.deepEqual(u.permissions, []);
});

test('HTTP: logout com cookie exige CSRF e limpa o cookie; logout-all revoga todas as sessões', async () => {
  const s = setup(); const r = await s.call(post('/v1/auth/register', goodReg)); const cookie = r.setCookies![0]!.split(';')[0]!;
  await s.call(post('/v1/auth/login', { identifier: 'ana_silva', password: goodReg.password })); // 2.ª sessão
  assert.equal((await s.call(post('/v1/auth/logout', undefined, { cookie }))).status, 403, 'sem Origin/X-Requested-With');
  const all = await s.call(post('/v1/auth/logout-all', undefined, { cookie, origin: ORIGIN, 'x-requested-with': 'criativoao' }));
  assert.equal(all.status, 200); assert.equal((all.body as any).data.sessionsRevoked, 2); assert.match(all.setCookies![0]!, /Max-Age=0/);
  assert.equal((await s.call({ path: '/v1/me', headers: { cookie } })).status, 401);
});

test('HTTP: limite de login por conta (10 falhas) => 429 + Retry-After; sucesso limpa o contador da conta; outras contas não são afetadas', async () => {
  const s = setup({ loginMax: 3 }); await s.auth.register(parseRegister(goodReg), cli); await s.auth.register(parseRegister({ ...goodReg, email: 'b@x.ao', username: 'bia_costa' }), cli);
  const bad = (ip: string, id = 'ana_silva') => s.call({ ...post('/v1/auth/login', { identifier: id, password: 'errada-errada' }), ip });
  assert.equal((await bad('10.0.0.1')).status, 401); assert.equal((await bad('10.0.0.2')).status, 401); assert.equal((await bad('10.0.0.3')).status, 401);
  const blocked = await bad('10.0.0.4'); assert.equal(blocked.status, 429); assert.ok(Number(blocked.headers!['Retry-After']) > 0); assert.equal((blocked.body as any).error.code, 'rate_limited');
  const rightWhileBlocked = await s.call({ ...post('/v1/auth/login', { identifier: 'ana_silva', password: goodReg.password }), ip: '10.0.0.5' }); assert.equal(rightWhileBlocked.status, 429, 'bloqueada mesmo com password certa');
  assert.equal((await bad('10.0.0.6', 'bia_costa')).status, 401, 'outra conta, outro IP: não afetada');
  s.clock.now = new Date(s.clock.now.getTime() + 901_000);
  assert.equal((await s.call({ ...post('/v1/auth/login', { identifier: 'ana_silva', password: goodReg.password }), ip: '10.0.0.7' })).status, 200, 'janela expirou');
});

test('HTTP: limite por IP no login e no registo', async () => {
  const s = setup({ loginMax: 3 }); await s.auth.register(parseRegister(goodReg), cli);
  for (const id of ['a1', 'a2', 'a3']) assert.equal((await s.call(post('/v1/auth/login', { identifier: id, password: 'errada-errada' }))).status, 401);
  assert.equal((await s.call(post('/v1/auth/login', { identifier: 'a4', password: 'errada-errada' }))).status, 429, 'credential stuffing do mesmo IP');
  const t = setup(); let last = 0;
  for (let i = 0; i < 6; i++) last = (await t.call(post('/v1/auth/register', { ...goodReg, email: `u${i}@x.ao`, username: `user_${i}_x` }))).status;
  assert.equal(last, 429, 'o 6.º registo por hora do mesmo IP é recusado');
});

test('HTTP: login web devolve cookie, nunca o token no corpo; corpo inválido => 400', async () => {
  const s = setup(); await s.auth.register(parseRegister(goodReg), cli);
  const ok = await s.call(post('/v1/auth/login', { identifier: 'ANA@example.ao', password: goodReg.password })); assert.equal(ok.status, 200); assert.ok(ok.setCookies?.[0]?.startsWith('sid='));
  assert.equal((await s.call(post('/v1/auth/login', { identifier: 5, password: {} }))).status, 400); assert.equal((await s.call(post('/v1/auth/login', undefined))).status, 400);
});
