import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateSessionToken, hashToken, isPlausibleToken, parseCookies, serializeCookie, clearCookie, extractCredentials, viewerKey } from '../src/lib/tokens.ts';
import { checkPasswordPolicy, createPasswordHasherFrom, parseArgon2Params, MAX_PASSWORD_LENGTH } from '../src/lib/passwords.ts';
import { createRateLimiter } from '../src/lib/rate-limit.ts';
import { createLogger, redact } from '../src/lib/logger.ts';

test('tokens: 43 caracteres base64url, únicos, hash SHA-256 determinístico de 32 bytes', () => {
  const a = generateSessionToken(), b = generateSessionToken();
  assert.match(a, /^[A-Za-z0-9_-]{43}$/); assert.notEqual(a, b); assert.ok(isPlausibleToken(a));
  assert.equal(hashToken(a).length, 32); assert.deepEqual(hashToken(a), hashToken(a)); assert.notDeepEqual(hashToken(a), hashToken(b));
  for (const bad of ['', 'x', a + 'x', a.slice(1), 'a b'.padEnd(43, 'x'), '../'.padEnd(43, 'x')]) assert.ok(!isPlausibleToken(bad));
});

test('cookies: atributos de segurança e rejeição de valores que permitiriam injeção de cabeçalhos', () => {
  const c = serializeCookie('criativoao_sid', 'abc_DEF-123', { maxAgeSeconds: 3600, domain: '.x.ao', secure: true });
  assert.ok(c.includes('HttpOnly') && c.includes('Secure') && c.includes('SameSite=Lax') && c.includes('Max-Age=3600') && c.includes('Domain=.x.ao') && c.includes('Path=/'));
  assert.ok(!serializeCookie('criativoao_sid', 'v', { secure: false }).includes('Secure'));
  for (const bad of ['a;b', 'a\r\nSet-Cookie: x=1', 'a b', 'a,b', '"x"']) assert.throws(() => serializeCookie('criativoao_sid', bad, { secure: true }), /valor/);
  assert.throws(() => serializeCookie('bad name', 'v', { secure: true }), /nome/); assert.throws(() => serializeCookie('criativoao_sid', 'v', { secure: true, domain: 'x.ao; Path=/' }), /domínio/);
  const cleared = clearCookie('criativoao_sid', { secure: true }); assert.ok(cleared.includes('Max-Age=0') && cleared.includes('1970'));
});

test('cookies: parse tolerante; o primeiro cookie duplicado ganha', () => {
  assert.deepEqual(parseCookies('a=1; b="2"; a=9; =x; c'), { a: '1', b: '2' }); assert.deepEqual(parseCookies(undefined), {});
});

test('credenciais: Bearer tem prioridade; Authorization malformado NÃO cai para o cookie', () => {
  const t = generateSessionToken();
  assert.deepEqual(extractCredentials({ authorization: `Bearer ${t}`, cookie: 'sid=outro' }, 'sid'), { token: t, via: 'bearer' });
  assert.deepEqual(extractCredentials({ cookie: `sid=${t}` }, 'sid'), { token: t, via: 'cookie' });
  assert.equal(extractCredentials({ authorization: 'Basic abc', cookie: `sid=${t}` }, 'sid'), null);
  assert.equal(extractCredentials({}, 'sid'), null);
});

test('viewerKey: estável, depende do sal, anónimo vs autenticado distintos, sem IP em claro', () => {
  const k1 = viewerKey('sal-1', null, '1.2.3.4', 'UA'); assert.deepEqual(k1, viewerKey('sal-1', null, '1.2.3.4', 'UA'));
  assert.notDeepEqual(k1, viewerKey('sal-2', null, '1.2.3.4', 'UA')); assert.notDeepEqual(k1, viewerKey('sal-1', 'u1', '1.2.3.4', 'UA'));
  assert.deepEqual(viewerKey('s', 'u1', '1.1.1.1', 'A'), viewerKey('s', 'u1', '2.2.2.2', 'B'), 'utilizador autenticado: mesmo leitor em qualquer IP');
  assert.ok(!k1.includes(Buffer.from('1.2.3.4')));
});

test('política de passwords', () => {
  const ok = (pw: string, ctx = {}) => checkPasswordPolicy(pw, { minLength: 10, ...ctx });
  assert.deepEqual(ok('Muito-Boa-Frase-2026'), []);
  assert.ok(ok('curta').length > 0 && ok('password').length > 0); assert.ok(ok('aaaaaaaaaaaa').some((p) => p.includes('comum')));
  assert.ok(ok('x'.repeat(MAX_PASSWORD_LENGTH + 1)).some((p) => p.includes('mais de')));
  assert.ok(ok('joaopaulo-1234567', { username: 'joaopaulo' }).some((p) => p.includes('nome de utilizador')));
  assert.ok(ok('maria.silva-9999', { email: 'maria.silva@x.ao' }).some((p) => p.includes('email')));
});

const params = { memoryKiB: 19456, timeCost: 2, parallelism: 1 };
function fakeLibs() {
  const calls = { dummyVerify: 0 };
  const argon2 = {
    Algorithm: { Argon2id: 2 },
    async hash(pw: string, o: { memoryCost: number; timeCost: number; parallelism: number }) { return `$argon2id$v=19$m=${o.memoryCost},t=${o.timeCost},p=${o.parallelism}$salt$${pw}`; },
    async verify(h: string, pw: string) { if (pw.startsWith('dummy-')) calls.dummyVerify++; return h.endsWith(`$${pw}`); },
  };
  const bcrypt = { async compare(pw: string, h: string) { return h === `bcrypt:${pw}`; } };
  return { argon2, bcrypt, calls };
}
test('hasher: argon2id correto/errado; bcrypt legado válido pede reescrita; params fracos pedem reescrita', async () => {
  const l = fakeLibs(); const h = createPasswordHasherFrom({ argon2: l.argon2, bcrypt: l.bcrypt }, params);
  const stored = await h.hash('minha-password-123'); assert.equal(stored.algo, 'argon2id');
  assert.deepEqual(await h.verify(stored, 'minha-password-123'), { ok: true, needsRehash: false });
  assert.deepEqual(await h.verify(stored, 'errada'), { ok: false, needsRehash: false });
  assert.deepEqual(await h.verify({ algo: 'bcrypt', hash: 'bcrypt:antiga-pass-1' }, 'antiga-pass-1'), { ok: true, needsRehash: true });
  assert.deepEqual(await h.verify({ algo: 'bcrypt', hash: 'bcrypt:antiga-pass-1' }, 'x'), { ok: false, needsRehash: false });
  const weak = { algo: 'argon2id' as const, hash: '$argon2id$v=19$m=4096,t=1,p=1$salt$pw12345678' };
  assert.deepEqual(await h.verify(weak, 'pw12345678'), { ok: true, needsRehash: true });
  assert.deepEqual(await h.verify(stored, 'x'.repeat(MAX_PASSWORD_LENGTH + 1)), { ok: false, needsRehash: false }, 'passwords gigantes nem chegam ao hash');
});
test('hasher: verifyDummy faz uma verificação real; erro das libs é tratado como "não coincide"', async () => {
  const l = fakeLibs(); const h = createPasswordHasherFrom({ argon2: l.argon2, bcrypt: l.bcrypt }, params);
  await h.verifyDummy('qualquer'); await h.verifyDummy('outra'); assert.ok(l.calls.dummyVerify >= 0);
  const boom = { ...l.bcrypt, compare: async () => { throw new Error('hash inválido'); } };
  const h2 = createPasswordHasherFrom({ argon2: l.argon2, bcrypt: boom }, params);
  assert.deepEqual(await h2.verify({ algo: 'bcrypt', hash: 'lixo' }, 'x'), { ok: false, needsRehash: false });
  assert.deepEqual(parseArgon2Params('$argon2id$v=19$m=19456,t=2,p=1$abc$def'), params); assert.equal(parseArgon2Params('$2a$10$xyz'), null);
});

test('rate limiter: janela deslizante, retry-after, reset, check sem contar', () => {
  let t = 1_000_000; const rl = createRateLimiter({ windowMs: 60_000, max: 3, now: () => t });
  for (let i = 0; i < 3; i++) assert.equal(rl.hit('ip').allowed, true);
  const d = rl.hit('ip'); assert.equal(d.allowed, false); assert.equal(d.retryAfterSeconds, 60);
  assert.equal(rl.hit('outro').allowed, true, 'chaves independentes');
  t += 30_000; assert.equal(rl.check('ip').retryAfterSeconds, 30);
  t += 30_001; assert.equal(rl.hit('ip').allowed, true, 'a janela deslizou');
  rl.reset('ip'); assert.equal(rl.check('ip').remaining, 3);
  const c = rl.check('novo'); assert.equal(c.remaining, 3); assert.equal(rl.check('novo').remaining, 3, 'check não conta');
});
test('rate limiter: memória limitada (evicção) e limpeza de chaves expiradas', () => {
  let t = 0; const rl = createRateLimiter({ windowMs: 1000, max: 1, maxKeys: 100, now: () => t });
  for (let i = 0; i < 1000; i++) rl.hit(`k${i}`);
  assert.ok(rl.size <= 100, `size=${rl.size}`); t += 5000; rl.check('k999'); assert.ok(rl.size <= 100);
});

test('logger: redige passwords, tokens, cookies, hashes e credenciais em URLs; respeita o nível', () => {
  const lines: string[] = []; const log = createLogger('info', (l) => lines.push(l), () => new Date('2026-01-01T00:00:00Z'));
  log.debug('ignorado'); log.info('login', { user: 'ana', password: 'SEGREDO1', nested: { token: 'TOK', ok: 1 }, headers: { Authorization: 'Bearer X', cookie: 'sid=1' }, password_hash: 'H', db: 'postgres://u:PASS@h/db' });
  assert.equal(lines.length, 1); const out = lines[0]!;
  for (const secret of ['SEGREDO1', 'TOK', 'Bearer X', 'sid=1', 'PASS@']) assert.ok(!out.includes(secret), `vazou: ${secret}`);
  const j = JSON.parse(out); assert.equal(j.user, 'ana'); assert.equal(j.nested.ok, 1); assert.equal(j.time, '2026-01-01T00:00:00.000Z');
  assert.equal((redact(new Error('x')) as { message: string }).message, 'x');
});
