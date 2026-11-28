import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { themes, palette, SEMANTIC_KEYS, TEXT_PAIRS, UI_PAIRS, contrastRatio, AA_TEXT, AA_UI, hexToRgb, generateTokensCss, generateTailwindTheme, cssVarName } from '../src/design/index.ts';

test('calculador de contraste: valores de referência da WCAG', () => {
  assert.equal(contrastRatio('#000000', '#FFFFFF').toFixed(2), '21.00');
  assert.equal(contrastRatio('#777777', '#FFFFFF').toFixed(2), '4.48');
  assert.equal(contrastRatio('#767676', '#FFFFFF').toFixed(2), '4.54');
  assert.equal(contrastRatio('#FFFFFF', '#FFFFFF').toFixed(2), '1.00');
  assert.throws(() => hexToRgb('#12345'), /inválida/);
});

for (const app of ['criativoao', 'crao'] as const) for (const mode of ['light', 'dark'] as const) {
  test(`acessibilidade WCAG AA: ${app}/${mode} — todos os pares texto/fundo ≥ ${AA_TEXT} e componentes ≥ ${AA_UI}`, () => {
    const t = themes[app][mode]; const fails: string[] = [];
    for (const [a, b] of TEXT_PAIRS) { const r = contrastRatio(t[a], t[b]); if (r < AA_TEXT) fails.push(`${a}/${b}=${r.toFixed(2)}`); }
    for (const [a, b] of UI_PAIRS) { const r = contrastRatio(t[a], t[b]); if (r < AA_UI) fails.push(`${a}/${b}=${r.toFixed(2)}`); }
    assert.deepEqual(fails, []);
  });
}

test('todos os temas definem todas as chaves semânticas com hexadecimais válidos', () => {
  for (const app of ['criativoao', 'crao'] as const) for (const mode of ['light', 'dark'] as const) {
    for (const k of SEMANTIC_KEYS) { assert.ok(k in themes[app][mode], `${app}/${mode} sem ${k}`); assert.doesNotThrow(() => hexToRgb(themes[app][mode][k])); }
    assert.equal(Object.keys(themes[app][mode]).length, SEMANTIC_KEYS.length, 'sem chaves a mais');
  }
});

test('identidade: a paleta contém terracota, dourado, verde profundo, marfim e grafite; CriativoAO usa terracota, CRAO usa verde', () => {
  for (const n of ['terracota', 'dourado', 'verde', 'marfim', 'grafite']) assert.ok(n in palette);
  assert.equal(themes.criativoao.light.primary, palette.terracota[600]); assert.equal(themes.crao.light.primary, palette.verde[600]);
  assert.notEqual(themes.criativoao.light.primary, themes.crao.light.primary, 'identidades distintas mas relacionadas');
  assert.equal(themes.criativoao.light.gold, themes.crao.light.gold, 'o dourado é o elo comum entre as duas identidades');
});

test('tokens.css commitado == gerado a partir de tokens.ts (sem desvios manuais)', () => {
  const file = fileURLToPath(new URL('../../../apps/web/src/styles/tokens.css', import.meta.url));
  assert.equal(readFileSync(file, 'utf8'), generateTokensCss(), 'corra: npm run tokens --workspace @criativoao/shared');
});

test('CSS gerado: cada bloco de tema declara todas as variáveis; escuro sob prefers-color-scheme e por data-theme', () => {
  const css = generateTokensCss();
  for (const k of SEMANTIC_KEYS) { const n = css.split(`${cssVarName(k)}:`).length - 1; assert.equal(n, 6, `${k} deve aparecer 6x (2 apps × [claro, escuro-media, escuro-forçado]) mas apareceu ${n}x`); }
  assert.match(css, /@media \(prefers-color-scheme: dark\)/); assert.match(css, /:root\[data-theme="dark"\]/); assert.match(css, /\[data-app="crao"\]/);
  assert.ok(css.includes(`--c-primary: ${hexToRgb(themes.crao.dark.primary).join(' ')};`));
  assert.equal(css.split('{').length, css.split('}').length, 'chavetas equilibradas');
});

test('tailwind-theme.json commitado == gerado; só tem cores da identidade (sem a paleta por omissão do Tailwind)', () => {
  const file = fileURLToPath(new URL('../../../apps/web/src/styles/tailwind-theme.json', import.meta.url));
  assert.equal(readFileSync(file, 'utf8'), generateTailwindTheme());
  const t = JSON.parse(generateTailwindTheme()) as { colors: Record<string, unknown> };
  for (const banned of ['red', 'blue', 'gray', 'slate', 'zinc', 'green', 'indigo']) assert.ok(!(banned in t.colors), `${banned} não deve existir`);
  for (const k of ['terracota', 'dourado', 'verde', 'marfim', 'grafite', 'ink', 'on-primary', 'nav-bg']) assert.ok(k in t.colors, `${k} em falta`);
  assert.equal((t.colors['primary'] as string), 'rgb(var(--c-primary) / <alpha-value>)');
});
