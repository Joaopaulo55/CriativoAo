import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDispatcher, securityHeaders } from '../src/http/dispatcher.ts';
import type { HttpRequest, Principal, Route } from '../src/http/types.ts';
import { AppError } from '../src/lib/errors.ts';
import { generateSessionToken } from '../src/lib/tokens.ts';
import { createLogger } from '../src/lib/logger.ts';

const ORIGIN = 'https://www.x.ao';
const T_GOOD = generateSessionToken(), T_BAD = generateSessionToken();
const principal: Principal = { userId: 'u1', username: 'ana', roles: ['reader'], permissions: new Set(), sessionId: 's1', via: 'cookie' };
const logs: string[] = [];
const routes: Route[] = [
  { method: 'GET', path: '/v1/ping', auth: 'public', handler: async () => ({ status: 200, body: { data: 'pong' } }) },
  { method: 'POST', path: '/v1/public-post', auth: 'public', handler: async () => ({ status: 201, body: { ok: true } }) },
  { method: 'GET', path: '/v1/me', auth: 'user', handler: async (_r, c) => ({ status: 200, body: { who: c.principal?.username, via: c.principal?.via } }) },
  { method: 'POST', path: '/v1/things/:id/do', auth: 'user', handler: async (_r, c) => ({ status: 200, body: { id: c.params['id'] } }) },
  { method: 'GET', path: '/v1/opt', auth: 'optional', handler: async (_r, c) => ({ status: 200, body: { anon: c.principal === null } }) },
  { method: 'GET', path: '/v1/boom', auth: 'public', handler: async () => { throw new Error('segredo interno: senha=XYZ'); } },
  { method: 'GET', path: '/v1/locked', auth: 'public', handler: async () => { throw new AppError(403, 'chapter_locked', 'Capítulo bloqueado'); } },
];
const d = createDispatcher({
  routes, corsAllowedOrigins: [ORIGIN, 'capacitor://localhost'], cookieName: 'sid', production: true, logger: createLogger('debug', (l) => logs.push(l)),
  authenticate: async (t) => (t === T_GOOD ? principal : null),
});
const req = (o: Partial<HttpRequest> & { path: string }): HttpRequest => ({ method: 'GET', query: {}, headers: {}, body: undefined, ip: '1.1.1.1', requestId: 'req-12345678', ...o });
const bodyOf = (r: { body?: unknown }) => r.body as Record<string, any>;

test('rota pública: 200, cabeçalhos de segurança, X-Request-Id e sem CORS para origem desconhecida', async () => {
  const r = await d.handle(req({ path: '/v1/ping', headers: { origin: 'https://evil.com' } }));
  assert.equal(r.status, 200); assert.equal(r.headers!['X-Content-Type-Options'], 'nosniff'); assert.equal(r.headers!['X-Request-Id'], 'req-12345678');
  assert.equal(r.headers!['Access-Control-Allow-Origin'], undefined); assert.match(r.headers!['Strict-Transport-Security']!, /max-age/); assert.equal(r.headers!['Cache-Control'], 'no-store');
  assert.equal(securityHeaders(false)['Strict-Transport-Security'], undefined);
});
test('CORS: origem permitida recebe cabeçalhos com credenciais e Vary; preflight 204', async () => {
  const r = await d.handle(req({ path: '/v1/ping', headers: { origin: ORIGIN } }));
  assert.equal(r.headers!['Access-Control-Allow-Origin'], ORIGIN); assert.equal(r.headers!['Access-Control-Allow-Credentials'], 'true'); assert.equal(r.headers!['Vary'], 'Origin');
  const pre = await d.handle(req({ method: 'OPTIONS', path: '/v1/me', headers: { origin: 'capacitor://localhost' } }));
  assert.equal(pre.status, 204); assert.match(pre.headers!['Access-Control-Allow-Headers']!, /X-Requested-With/);
  const preBad = await d.handle(req({ method: 'OPTIONS', path: '/v1/me', headers: { origin: 'https://evil.com' } }));
  assert.equal(preBad.status, 204); assert.equal(preBad.headers!['Access-Control-Allow-Origin'], undefined);
});
test('rota inexistente => 404 not_found com requestId', async () => {
  const r = await d.handle(req({ path: '/v1/nao-existe' })); assert.equal(r.status, 404); assert.equal(bodyOf(r)['error'].code, 'not_found'); assert.equal(bodyOf(r)['error'].requestId, 'req-12345678');
});
test('autenticação: sem token 401; token inválido/forjado 401; válido 200', async () => {
  assert.equal((await d.handle(req({ path: '/v1/me' }))).status, 401);
  assert.equal((await d.handle(req({ path: '/v1/me', headers: { cookie: `sid=${T_BAD}` } }))).status, 401);
  assert.equal((await d.handle(req({ path: '/v1/me', headers: { cookie: 'sid=nao-e-um-token' } }))).status, 401);
  const ok = await d.handle(req({ path: '/v1/me', headers: { cookie: `sid=${T_GOOD}` } })); assert.equal(ok.status, 200); assert.equal(bodyOf(ok)['who'], 'ana'); assert.equal(bodyOf(ok)['via'], 'cookie');
});
test('Bearer: autentica e marca via=bearer; Authorization malformado => 401 (não cai para o cookie)', async () => {
  const ok = await d.handle(req({ path: '/v1/me', headers: { authorization: `Bearer ${T_GOOD}` } })); assert.equal(bodyOf(ok)['via'], 'bearer');
  const bad = await d.handle(req({ path: '/v1/me', headers: { authorization: 'Basic xyz', cookie: `sid=${T_GOOD}` } })); assert.equal(bad.status, 401);
});
test('rota "optional": anónimo passa como null; token inválido também (não falha)', async () => {
  assert.equal(bodyOf(await d.handle(req({ path: '/v1/opt' })))['anon'], true);
  assert.equal(bodyOf(await d.handle(req({ path: '/v1/opt', headers: { cookie: `sid=${T_BAD}` } })))['anon'], true);
  assert.equal(bodyOf(await d.handle(req({ path: '/v1/opt', headers: { cookie: `sid=${T_GOOD}` } })))['anon'], false);
});
test('CSRF: POST com cookie exige Origin permitido E X-Requested-With; Bearer não precisa', async () => {
  const mk = (h: Record<string, string>) => req({ method: 'POST', path: '/v1/things/42/do', headers: { cookie: `sid=${T_GOOD}`, ...h } });
  assert.equal((await d.handle(mk({}))).status, 403, 'sem Origin');
  assert.equal((await d.handle(mk({ origin: ORIGIN }))).status, 403, 'sem cabeçalho personalizado');
  assert.equal((await d.handle(mk({ origin: 'https://evil.com', 'x-requested-with': 'criativoao' }))).status, 403, 'origem alheia');
  assert.equal((await d.handle(mk({ origin: ORIGIN, 'x-requested-with': 'outro' }))).status, 403, 'valor errado');
  const ok = await d.handle(mk({ origin: ORIGIN, 'x-requested-with': 'criativoao' })); assert.equal(ok.status, 200); assert.equal(bodyOf(ok)['id'], '42');
  const bearer = await d.handle(req({ method: 'POST', path: '/v1/things/7/do', headers: { authorization: `Bearer ${T_GOOD}` } })); assert.equal(bearer.status, 200, 'cliente nativo sem Origin');
});
test('pedidos não seguros de origem não permitida são recusados mesmo em rotas públicas (login CSRF)', async () => {
  assert.equal((await d.handle(req({ method: 'POST', path: '/v1/public-post', headers: { origin: 'https://evil.com' } }))).status, 403);
  assert.equal((await d.handle(req({ method: 'POST', path: '/v1/public-post', headers: { origin: ORIGIN } }))).status, 201);
  assert.equal((await d.handle(req({ method: 'POST', path: '/v1/public-post' }))).status, 201, 'sem Origin (curl/nativo) e sem cookie: permitido');
});
test('erro inesperado => 500 genérico (sem vazar a mensagem), logado com requestId; AppError 4xx não é logado como erro', async () => {
  logs.length = 0;
  const r = await d.handle(req({ path: '/v1/boom' })); assert.equal(r.status, 500);
  assert.ok(!JSON.stringify(r.body).includes('segredo interno') && !JSON.stringify(r.body).includes('XYZ')); assert.equal(bodyOf(r)['error'].code, 'internal_error');
  assert.equal(logs.length, 1); assert.ok(logs[0]!.includes('req-12345678'));
  const before = logs.length; const l = await d.handle(req({ path: '/v1/locked' })); assert.equal(l.status, 403); assert.equal(bodyOf(l)['error'].code, 'chapter_locked'); assert.equal(logs.length, before);
});
test('parâmetros de rota são descodificados; % inválido não rebenta', async () => {
  const ok = await d.handle(req({ method: 'POST', path: '/v1/things/a%20b/do', headers: { authorization: `Bearer ${T_GOOD}` } })); assert.equal(bodyOf(ok)['id'], 'a b');
  const bad = await d.handle(req({ method: 'POST', path: '/v1/things/%E0%A4%A/do', headers: { authorization: `Bearer ${T_GOOD}` } })); assert.equal(bad.status, 200); assert.equal(bodyOf(bad)['id'], '');
});
