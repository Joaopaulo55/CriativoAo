import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApiClient, ApiError, fieldErrorsOf } from '../src/api-client.ts';

interface Call { url: string; init: RequestInit }
function mk(responder: (c: Call) => Response | Promise<Response>, o: { client?: 'web' | 'ios'; token?: string | null; timeoutMs?: number } = {}) {
  const calls: Call[] = [];
  const f = (async (url: string, init: RequestInit) => { const c = { url, init }; calls.push(c); return responder(c); }) as unknown as typeof fetch;
  const opts: Parameters<typeof createApiClient>[0] = { baseUrl: 'https://api.x.ao/', fetch: f };
  if (o.client) opts.client = o.client; if (o.token !== undefined) opts.getToken = () => o.token!; if (o.timeoutMs) opts.timeoutMs = o.timeoutMs;
  return { api: createApiClient(opts), calls };
}
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const hdr = (c: Call) => c.init.headers as Record<string, string>;

test('GET: desembrulha {data}, URL sem barra dupla, cookies incluídos, sem cabeçalho CSRF', async () => {
  const { api, calls } = mk(() => json(200, { data: { id: 'u1' } }));
  assert.deepEqual(await api.auth.me(), { id: 'u1' });
  assert.equal(calls[0]!.url, 'https://api.x.ao/v1/me'); assert.equal(calls[0]!.init.credentials, 'include'); assert.equal(hdr(calls[0]!)['X-Requested-With'], undefined);
  assert.equal(hdr(calls[0]!)['Authorization'], undefined);
});
test('POST: CSRF obrigatório (X-Requested-With), Content-Type JSON, corpo serializado', async () => {
  const { api, calls } = mk(() => json(201, { data: { userId: 'u1' } }));
  await api.auth.register({ email: 'a@x.ao', username: 'ana', displayName: 'Ana', password: 'p', accountType: 'author' });
  const h = hdr(calls[0]!); assert.equal(h['X-Requested-With'], 'criativoao'); assert.equal(h['Content-Type'], 'application/json'); assert.equal(h['X-Client'], 'web');
  assert.deepEqual(JSON.parse(calls[0]!.init.body as string), { email: 'a@x.ao', username: 'ana', displayName: 'Ana', password: 'p', accountType: 'author' });
  await api.auth.logout(); assert.equal(hdr(calls[1]!)['Content-Type'], undefined, 'sem corpo, sem Content-Type');
});
test('nativo: Bearer, sem cookies (credentials omit), X-Client ios; token nunca vai no URL', async () => {
  const { api, calls } = mk(() => json(200, { data: {} }), { client: 'ios', token: 'TOK123' });
  await api.auth.me();
  assert.equal(hdr(calls[0]!)['Authorization'], 'Bearer TOK123'); assert.equal(calls[0]!.init.credentials, 'omit'); assert.equal(hdr(calls[0]!)['X-Client'], 'ios'); assert.ok(!calls[0]!.url.includes('TOK123'));
  const none = mk(() => json(200, { data: {} }), { client: 'ios', token: null }); await none.api.auth.me(); assert.equal(hdr(none.calls[0]!)['Authorization'], undefined);
});
test('erro da API vira ApiError com status, código, mensagem, detalhes e requestId', async () => {
  const { api } = mk(() => json(409, { error: { code: 'conflict', message: 'Este email já está registado.', details: { field: 'email' }, requestId: 'req-1' } }));
  await assert.rejects(() => api.auth.login({ identifier: 'a', password: 'b' }), (e: unknown) => e instanceof ApiError && e.status === 409 && e.code === 'conflict' && e.requestId === 'req-1' && !e.isNetwork);
});
test('401 mantém o código unauthenticated (a UI decide: anónimo)', async () => {
  const { api } = mk(() => json(401, { error: { code: 'unauthenticated', message: 'Autenticação necessária', requestId: 'r' } }));
  await assert.rejects(() => api.auth.me(), (e: unknown) => e instanceof ApiError && e.status === 401 && e.code === 'unauthenticated');
});
test('resposta não-JSON (HTML de um proxy 502) => invalid_response sem expor o HTML', async () => {
  const { api } = mk(() => new Response('<html>Bad gateway nginx/1.2</html>', { status: 502 }));
  await assert.rejects(() => api.auth.me(), (e: unknown) => e instanceof ApiError && e.code === 'invalid_response' && !e.message.includes('nginx'));
  const ok200 = mk(() => new Response('not json', { status: 200 })); await assert.rejects(() => ok200.api.auth.me(), (e: unknown) => (e as ApiError).code === 'invalid_response');
  const noData = mk(() => json(200, { foo: 1 })); await assert.rejects(() => noData.api.auth.me(), (e: unknown) => (e as ApiError).code === 'invalid_response');
});
test('falha de rede => network_error (isNetwork); tempo esgotado => timeout', async () => {
  const down = mk(() => { throw new TypeError('fetch failed'); });
  await assert.rejects(() => down.api.auth.me(), (e: unknown) => e instanceof ApiError && e.code === 'network_error' && e.isNetwork && /ligação/.test(e.message));
  const hang = mk((c) => new Promise<Response>((_, rej) => { (c.init.signal as AbortSignal).addEventListener('abort', () => rej(new DOMException('abortado', 'AbortError'))); }), { timeoutMs: 20 });
  await assert.rejects(() => hang.api.auth.me(), (e: unknown) => e instanceof ApiError && e.code === 'timeout' && e.isNetwork);
});
test('204 devolve undefined; baseUrl e caminho inválidos são recusados cedo', async () => {
  const { api } = mk(() => new Response(null, { status: 204 })); assert.equal(await api.request('DELETE', '/v1/x'), undefined);
  assert.throws(() => createApiClient({ baseUrl: 'api.x.ao' }), /http/); assert.throws(() => createApiClient({ baseUrl: '//evil.com/api' }), /http/); assert.throws(() => createApiClient({ baseUrl: '/api?x=1' }), /http/); await assert.rejects(() => api.request('GET', 'v1/x'), /começar por/);
});
test('fieldErrorsOf: 400 com detalhes por campo, 409 com {field}, outros => {}', () => {
  assert.deepEqual(fieldErrorsOf(new ApiError(400, 'validation_error', 'x', { email: 'Email inválido.', n: 3 })), { email: 'Email inválido.' });
  assert.deepEqual(fieldErrorsOf(new ApiError(409, 'conflict', 'Este email já está registado.', { field: 'email' })), { email: 'Este email já está registado.' });
  assert.deepEqual(fieldErrorsOf(new ApiError(401, 'unauthenticated', 'x')), {}); assert.deepEqual(fieldErrorsOf(new Error('x')), {}); assert.deepEqual(fieldErrorsOf(new ApiError(409, 'conflict', 'x')), {});
});

test('baseUrl relativo ("/api", proxy do Next): pedidos vão para o próprio domínio', async () => {
  const calls: string[] = [];
  const f = (async (url: string) => { calls.push(url); return json(200, { data: { id: 'u' } }); }) as unknown as typeof fetch;
  const api = createApiClient({ baseUrl: '/api/', fetch: f }); await api.auth.me();
  assert.deepEqual(calls, ['/api/v1/me']);
});
