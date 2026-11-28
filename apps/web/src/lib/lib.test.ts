import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { ROUTES } from '@criativoao/shared';
import { THEME_INIT_SCRIPT, THEME_STORAGE_KEY, applyTheme, nextTheme, parseTheme } from './theme';
import { craoNavItems, isActive, siteNavItems } from './nav';
import { resolveApiBaseUrl } from './api';
import { cn } from './cn';
import { anon, authedAuthor, authedReader, failed, loading } from '@/test-utils/fixtures';

test('parseTheme: só "light" e "dark" são preferências; o resto é "system"', () => {
  assert.deepEqual(['light', 'dark', 'system', 'x', '', null, undefined].map((v) => parseTheme(v as string | null | undefined)), ['light', 'dark', 'system', 'system', 'system', 'system', 'system']);
});
test('nextTheme: alterna a partir do tema EFETIVO (um clique muda sempre o que se vê)', () => {
  assert.equal(nextTheme('system', true), 'light'); assert.equal(nextTheme('system', false), 'dark');
  assert.equal(nextTheme('light', true), 'dark'); assert.equal(nextTheme('dark', false), 'light');
});
test('applyTheme: system remove o atributo; light/dark definem-no', () => {
  const attrs = new Map<string, string>(); const root = { setAttribute: (k: string, v: string) => attrs.set(k, v), removeAttribute: (k: string) => attrs.delete(k) };
  applyTheme(root, 'dark'); assert.equal(attrs.get('data-theme'), 'dark'); applyTheme(root, 'light'); assert.equal(attrs.get('data-theme'), 'light'); applyTheme(root, 'system'); assert.equal(attrs.has('data-theme'), false);
});
function runInitScript(stored: string | null | 'THROW') {
  const attrs = new Map<string, string>();
  const ctx = { document: { documentElement: { setAttribute: (k: string, v: string) => attrs.set(k, v) } }, localStorage: { getItem: (k: string) => { if (stored === 'THROW') throw new Error('bloqueado'); return k === THEME_STORAGE_KEY ? stored : null; } } };
  vm.runInNewContext(THEME_INIT_SCRIPT, ctx); return attrs;
}
test('script de tema (corre antes da pintura): aplica light/dark guardados; ignora lixo; nunca rebenta (localStorage bloqueado)', () => {
  assert.equal(runInitScript('dark').get('data-theme'), 'dark'); assert.equal(runInitScript('light').get('data-theme'), 'light');
  assert.equal(runInitScript('system').has('data-theme'), false); assert.equal(runInitScript('<script>').has('data-theme'), false); assert.equal(runInitScript(null).has('data-theme'), false);
  assert.doesNotThrow(() => runInitScript('THROW')); assert.ok(THEME_INIT_SCRIPT.length < 300, 'script pequeno');
});
test('navegação: só há itens para páginas que existem e variam com a sessão', () => {
  const labels = (s: Parameters<typeof siteNavItems>[0]) => siteNavItems(s).map((i) => i.label);
  assert.deepEqual(labels(anon), ['Início', 'Entrar']); assert.deepEqual(labels(authedReader), ['Início', 'Conta']); assert.deepEqual(labels(authedAuthor), ['Início', 'Conta', 'Estúdio']);
  assert.deepEqual(labels(loading), ['Início']); assert.deepEqual(labels(failed), ['Início']);
  const known = new Set<string>(Object.values(ROUTES));
  for (const s of [anon, authedReader, authedAuthor, loading, failed]) for (const i of siteNavItems(s)) assert.ok(known.has(i.href), `${i.href} não é uma rota conhecida`);
  for (const i of craoNavItems()) assert.ok(known.has(i.href));
});
test('isActive: "/" só exato; as outras também por prefixo (mas não por prefixo parcial de palavra)', () => {
  assert.equal(isActive('/', '/'), true); assert.equal(isActive('/', '/conta'), false); assert.equal(isActive('/crao', '/crao'), true); assert.equal(isActive('/crao', '/crao/obras'), true);
  assert.equal(isActive('/crao', '/craozinho'), false); assert.equal(isActive('/conta', null), false); assert.equal(isActive('/conta', undefined), false);
});
test('resolveApiBaseUrl: por omissão aponta para a API local; respeita "/api" (proxy)', () => {
  assert.equal(resolveApiBaseUrl(undefined), 'http://localhost:4000'); assert.equal(resolveApiBaseUrl('  '), 'http://localhost:4000'); assert.equal(resolveApiBaseUrl('/api'), '/api'); assert.equal(resolveApiBaseUrl('https://api.x.ao'), 'https://api.x.ao');
});
test('cn ignora valores vazios', () => { assert.equal(cn('a', false, null, undefined, '', 'b'), 'a b'); });
