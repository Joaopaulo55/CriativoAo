import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { FIXTURES } from '@/test-utils/fixtures';
import { buildPreview } from '../scripts/preview-lib';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('pré-visualização: 1 página por ecrã × (claro, escuro) + índice; HTML autónomo com o CSS real da identidade e sem recursos externos', async () => {
  const out = mkdtempSync(path.join(tmpdir(), 'preview-'));
  const r = await buildPreview(out, WEB);
  assert.equal(r.files.length, FIXTURES.length * 2); assert.deepEqual(readdirSync(out).sort(), [...r.files, 'index.html'].sort());
  for (const f of r.files) {
    const html = readFileSync(path.join(out, f), 'utf8');
    assert.ok(html.startsWith('<!doctype html>')); assert.match(html, new RegExp(`data-theme="${f.includes('.dark.') ? 'dark' : 'light'}"`));
    assert.match(html, /--c-primary: \d+ \d+ \d+;/); assert.match(html, /\.bg-primary\s*\{/); assert.ok(!/<script/i.test(html), `${f}: sem scripts`);
    assert.ok(!/(href|src)=["']https?:\/\//.test(html), `${f}: recurso externo`); assert.ok(!/@import|url\(["']?https?:/.test(html), `${f}: CSS externo`);
  }
  const home = readFileSync(path.join(out, 'home-anonimo.light.html'), 'utf8'); assert.match(home, /Histórias que nascem aqui/); assert.match(home, /data-app="criativoao"/);
  assert.match(readFileSync(path.join(out, 'crao-painel.dark.html'), 'utf8'), /data-app="crao"/);
});
test('pré-visualização: o índice tem JavaScript válido e referencia só páginas que existem', async () => {
  const out = mkdtempSync(path.join(tmpdir(), 'preview-')); const r = await buildPreview(out, WEB);
  const idx = readFileSync(path.join(out, 'index.html'), 'utf8'); const script = /<script>([\s\S]*)<\/script>/.exec(idx)![1]!;
  assert.doesNotThrow(() => new vm.Script(script)); const pages = JSON.parse(/const pages = (\[.*?\]);/.exec(script)![1]!) as string[];
  assert.equal(pages.length, FIXTURES.length); for (const p of pages) for (const m of ['light', 'dark']) assert.ok(r.files.includes(`${p}.${m}.html`), `${p}.${m}.html`);
  assert.match(idx, /dados de EXEMPLO/);
});
