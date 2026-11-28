import { test } from 'node:test';
import assert from 'node:assert/strict';
import { logoGlyph, logoShapes } from '@criativoao/shared/design';
import { LogoMark, Logo } from './Logo';
import { render } from '@/test-utils/fixtures';
import { find, parseHtml, textOf, classesOf } from '@/test-utils/html';

for (const app of ['criativoao', 'crao'] as const) {
  test(`LogoMark(${app}) desenha EXATAMENTE a geometria partilhada (a mesma dos ícones da PWA)`, () => {
    const svg = find(parseHtml(render(<LogoMark app={app} />)), (n) => n.tag === 'svg')[0]!;
    const shapes = svg.children.filter((c) => typeof c !== 'string') as ReturnType<typeof find>;
    const expected = logoShapes(app); assert.equal(shapes.length, expected.length); assert.ok(logoGlyph(app).length === expected.length - 1);
    shapes.forEach((el, i) => { assert.equal(el.tag, expected[i]!.tag); assert.equal(el.attrs['fill'], expected[i]!.attrs['fill'] === undefined ? undefined : String(expected[i]!.attrs['fill'])); });
    assert.equal(svg.attrs['viewbox'], '0 0 64 64');
  });
}
test('Logo sobre a barra de navegação usa as cores da barra (legível no fundo escuro do CRAO)', () => {
  const on = parseHtml(render(<Logo app="crao" onNav />)); const off = parseHtml(render(<Logo app="crao" />));
  const word = (t: ReturnType<typeof parseHtml>) => find(t, (n) => n.tag === 'span' && textOf(n).startsWith('CRAO') && classesOf(n).includes('font-display'))[0]!;
  assert.ok(classesOf(word(on)).includes('text-nav-ink') && !classesOf(word(on)).includes('text-ink')); assert.ok(classesOf(word(off)).includes('text-ink'));
});
