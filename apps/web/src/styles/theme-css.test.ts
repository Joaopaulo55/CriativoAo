// Simula a CASCATA do CSS dos temas (especificidade + ordem + @media) para TODAS as combinações e compara a cor vencedora com tokens.ts.
// Prova que: sistema claro/escuro, data-theme forçado e data-app (CriativoAO/CRAO) resolvem como pretendido, sem browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { hexToRgb, themes } from '@criativoao/shared/design';
import type { SemanticKey } from '@criativoao/shared/design';

interface El { tag: string; attrs: Record<string, string> }
interface Decl { selector: string; spec: number; order: number; value: string; inDarkMedia: boolean }

const css = readFileSync(fileURLToPath(new URL('./tokens.css', import.meta.url)), 'utf8');
const postcss = createRequire(import.meta.url)('postcss');
const root = postcss.parse(css);

const splitCompounds = (sel: string) => sel.trim().split(/\s+(?![^[]*\])(?![^(]*\))/);
const TOKEN = /:root|:not\((\[[^\]]+\])\)|\[([a-z-]+)="([^"]*)"\]/g;
function compoundMatches(c: string, e: El): boolean {
  const rest = c.replace(TOKEN, ''); assert.equal(rest, '', `seletor não suportado pelo mini-motor: ${c}`);
  for (const m of c.matchAll(TOKEN)) {
    if (m[0] === ':root') { if (e.tag !== 'html') return false; }
    else if (m[0].startsWith(':not(')) { const a = /\[([a-z-]+)="([^"]*)"\]/.exec(m[1]!)!; if (e.attrs[a[1]!] === a[2]) return false; }
    else if (e.attrs[m[2]!] !== m[3]) return false;
  }
  return true;
}
function matches(sel: string, chain: El[]): boolean {
  const comps = splitCompounds(sel);
  const go = (ci: number, ei: number): boolean => {
    if (ci < 0) return true;
    if (ci === comps.length - 1) return ei >= 0 && compoundMatches(comps[ci]!, chain[ei]!) && go(ci - 1, ei - 1);
    for (let k = ei; k >= 0; k--) if (compoundMatches(comps[ci]!, chain[k]!) && go(ci - 1, k - 1)) return true;
    return false;
  };
  return go(comps.length - 1, chain.length - 1);
}
const specificity = (sel: string) => (sel.match(TOKEN) ?? []).length; // :root, [attr] e :not([attr]) contam 1 cada (nível de classe)

function collect(varName: string): Decl[] {
  const out: Decl[] = []; let order = 0;
  root.walkRules((rule: { selectors: string[]; parent: { type: string; params?: string }; walkDecls: (n: string, cb: (d: { value: string }) => void) => void }) => {
    const dark = rule.parent.type === 'atrule' && /prefers-color-scheme:\s*dark/.test(rule.parent.params ?? '');
    rule.walkDecls(varName, (d) => { for (const s of rule.selectors) out.push({ selector: s.replace(/\s+/g, ' ').trim(), spec: specificity(s), order: order++, value: d.value, inDarkMedia: dark }); });
  });
  return out;
}
function resolve(varName: string, chain: El[], prefersDark: boolean): string {
  const cands = collect(varName).filter((d) => (!d.inDarkMedia || prefersDark) && matches(d.selector, chain));
  assert.ok(cands.length > 0, `${varName}: nenhuma regra aplica-se a ${JSON.stringify(chain)}`);
  return cands.sort((a, b) => b.spec - a.spec || b.order - a.order)[0]!.value;
}

const KEYS: SemanticKey[] = ['bg', 'surface', 'ink', 'inkMuted', 'primary', 'onPrimary', 'navBg', 'ring', 'danger'];
const kebab = (k: string) => k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
const rgb = (hex: string) => hexToRgb(hex).join(' ');

for (const target of ['html', 'criativoao', 'crao'] as const) for (const theme of [undefined, 'light', 'dark'] as const) for (const prefersDark of [false, true]) {
  test(`cascata dos temas: alvo=${target} data-theme=${theme ?? '(nenhum)'} sistema=${prefersDark ? 'escuro' : 'claro'}`, () => {
    const html: El = { tag: 'html', attrs: theme ? { 'data-theme': theme } : {} };
    const chain: El[] = target === 'html' ? [html] : [html, { tag: 'div', attrs: { 'data-app': target } }];
    const mode = theme ?? (prefersDark ? 'dark' : 'light'); const app = target === 'crao' ? 'crao' : 'criativoao';
    for (const k of KEYS) assert.equal(resolve(`--c-${kebab(k)}`, chain, prefersDark), rgb(themes[app][mode][k]), `${k}: esperado ${app}/${mode}`);
    assert.equal(resolve('color-scheme', chain, prefersDark), mode, 'color-scheme (controlos nativos: scrollbars, inputs)');
  });
}
test('mini-motor: deteta um seletor mal escrito (mutação): sem a regra escura forçada, data-theme=dark NÃO ficaria escuro', () => {
  const dec = collect('--c-bg').filter((d) => !d.selector.includes('[data-theme="dark"]'));
  const chain: El[] = [{ tag: 'html', attrs: { 'data-theme': 'dark' } }]; const cands = dec.filter((d) => (!d.inDarkMedia || false) && matches(d.selector, chain));
  assert.equal(cands.sort((a, b) => b.spec - a.spec || b.order - a.order)[0]!.value, rgb(themes.criativoao.light.bg), 'sem a regra forçada o resultado seria o claro (o teste principal apanharia isto)');
});
