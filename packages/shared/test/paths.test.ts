import { test } from 'node:test';
import assert from 'node:assert/strict';
import { safeNextPath, ROUTES } from '../src/paths.ts';

test('safeNextPath: aceita caminhos internos', () => {
  for (const p of ['/', '/crao', '/conta?x=1', '/obra/abc#cap-2']) assert.equal(safeNextPath(p), p);
});
test('safeNextPath: bloqueia open-redirect e esquemas perigosos', () => {
  for (const bad of ['//evil.com', '/\\evil.com', 'https://evil.com', 'http://x', 'javascript:alert(1)', 'data:text/html,x', 'evil.com', '', '/ok\nSet-Cookie: a=b', '/a\\b', '/%0d%0a' + 'x'.repeat(400), '///evil.com', '/\tx'])
    assert.equal(safeNextPath(bad), ROUTES.home, `deveria rejeitar ${JSON.stringify(bad).slice(0, 40)}`);
  assert.equal(safeNextPath(null), '/'); assert.equal(safeNextPath(undefined, '/crao'), '/crao');
});
test('safeNextPath: não volta a /entrar nem /registo (evita ciclos)', () => {
  for (const p of ['/entrar', '/registo', '/entrar?next=/x', '/registo#a']) assert.equal(safeNextPath(p, '/conta'), '/conta');
  assert.equal(safeNextPath('/entrarx'), '/entrarx', 'prefixo parecido não é bloqueado');
});
