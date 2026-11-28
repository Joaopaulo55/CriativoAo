// Verificações transversais sobre TODOS os ecrãs/estados renderizados e sobre o código-fonte.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROUTES } from '@criativoao/shared';
import { themes, contrastRatio, AA_TEXT } from '@criativoao/shared/design';
import type { SemanticKey } from '@criativoao/shared/design';
import { renderAll } from '@/test-utils/fixtures';
import { ancestors, classesOf, directText, find, parseHtml, textOf, walk } from '@/test-utils/html';
import type { HNode } from '@/test-utils/html';

const SRC = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.resolve(SRC, '..');
const rendered = renderAll().map((r) => ({ ...r, tree: parseHtml(r.html) }));
const sources = (() => {
  const out: Array<{ file: string; rel: string; text: string }> = [];
  const visit = (dir: string) => { for (const e of readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) visit(p); else if (/\.(ts|tsx|css)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) && !p.includes('test-utils')) out.push({ file: p, rel: path.relative(SRC, p), text: readFileSync(p, 'utf8') }); } };
  visit(SRC); return out;
})();
const code = sources.filter((s) => /\.tsx?$/.test(s.rel));

// ---------------------------------------------------------------- CSS / Tailwind
const escapeClass = (t: string) => t.replace(/[^A-Za-z0-9_-]/g, (c) => `\\${c}`);
function candidateClasses(): string[] {
  const set = new Set<string>();
  const add = (s: string) => { for (const t of s.split(/\s+/)) if (t && !t.includes('${') && !t.includes('{')) set.add(t); };
  for (const r of rendered) for (const n of walk(r.tree)) for (const c of classesOf(n)) set.add(c);
  for (const s of code) {
    for (const m of s.text.matchAll(/className="([^"]*)"/g)) add(m[1]!);
    for (const m of s.text.matchAll(/\btw\(\s*'([^']*)'\s*\)/g)) add(m[1]!);
    for (const m of s.text.matchAll(/\bcn\(([^)]*)\)/g)) for (const q of m[1]!.matchAll(/'([^']*)'/g)) add(q[1]!);
  }
  for (const marker of ['peer', 'group']) set.delete(marker); // marcadores do Tailwind: não geram CSS
  return [...set];
}
test('Tailwind: TODAS as classes usadas (renderizadas + estáticas) compilam para CSS real (paleta da identidade, sem classes inventadas)', async () => {
  const req = createRequire(import.meta.url);
  const postcss = req('postcss'); const tailwind = req('tailwindcss'); const base = req(path.join(WEB, 'tailwind.config.cjs'));
  const tokens = candidateClasses();
  const css = readFileSync(path.join(SRC, 'styles/globals.css'), 'utf8');
  const result = await postcss([tailwind({ ...base, content: [{ raw: tokens.join(' '), extension: 'html' }] })]).process(css, { from: path.join(SRC, 'styles/globals.css') });
  assert.equal(result.warnings().length, 0);
  const missing = tokens.filter((t) => !result.css.includes(`.${escapeClass(t)}`));
  assert.deepEqual(missing, [], `classes que NÃO geram CSS (typo, ou cor fora da paleta): ${missing.join(' ')}`);
  assert.ok(tokens.length > 150, `só ${tokens.length} classes analisadas`);
  assert.match(result.css, /@media \(min-width: 768px\)/); assert.match(result.css, /color-scheme|--c-/.source ? /rgb\(var\(--c-/ : /x/);
});
test('Tailwind: a paleta por omissão está desligada (bg-red-500 e afins não compilam)', async () => {
  const req = createRequire(import.meta.url); const postcss = req('postcss'); const tailwind = req('tailwindcss'); const base = req(path.join(WEB, 'tailwind.config.cjs'));
  const r = await postcss([tailwind({ ...base, content: [{ raw: 'bg-red-500 text-gray-700 bg-blue-600 border-slate-200 bg-primary', extension: 'html' }] })]).process('@tailwind utilities;', { from: undefined });
  assert.ok(r.css.includes('.bg-primary')); for (const c of ['bg-red-500', 'text-gray-700', 'bg-blue-600', 'border-slate-200']) assert.ok(!r.css.includes(`.${c}`), c);
});

function groupOf(token: string): string | null {
  const i = token.lastIndexOf(':'); const v = i >= 0 ? token.slice(0, i + 1) : ''; const b = i >= 0 ? token.slice(i + 1) : token;
  const spacing = /^(h|w|min-h|min-w|max-h|max-w|p|px|py|pt|pb|pl|pr|m|mx|my|mt|mb|ml|mr|gap|gap-x|gap-y|space-x|space-y|rounded|leading|tracking|z|inset-x|inset-y)-/.exec(b);
  if (spacing) return v + spacing[1];
  if (/^text-(xs|sm|base|lg|xl|[2-9]xl)$/.test(b)) return `${v}text-size`;
  if (/^font-(thin|light|normal|medium|semibold|bold)$/.test(b)) return `${v}font-weight`;
  if (/^font-(sans|serif|display)$/.test(b)) return `${v}font-family`;
  if (/^text-(ink|ink-muted|link|danger|bg|primary|accent|nav-ink|nav-ink-muted|on-[a-z-]+)$/.test(b)) return `${v}text-color`;
  if (/^bg-(?!opacity)/.test(b)) return `${v}bg-color`;
  if (/^(flex|inline-flex|grid|block|inline-block|inline|hidden)$/.test(b)) return `${v}display`;
  if (/^flex-(col|row)$/.test(b)) return `${v}flex-direction`;
  if (/^items-/.test(b)) return `${v}items`; if (/^justify-/.test(b)) return `${v}justify`;
  return null;
}
test('Classes: nenhum elemento tem utilitários em conflito (ex.: h-4 e h-5, flex e hidden) em NENHUM ecrã/estado', () => {
  const problems: string[] = [];
  for (const r of rendered) for (const n of walk(r.tree)) {
    const seen = new Map<string, string>();
    for (const c of classesOf(n)) { const g = groupOf(c); if (!g) continue; const prev = seen.get(g); if (prev && prev !== c) problems.push(`${r.name}: <${n.tag}> tem "${prev}" e "${c}" (${g})`); seen.set(g, c); }
  }
  assert.deepEqual([...new Set(problems)], []);
});

// ---------------------------------------------------------------- contraste em contexto
const TEXT: Record<string, SemanticKey> = { 'text-ink': 'ink', 'text-ink-muted': 'inkMuted', 'text-link': 'link', 'text-danger': 'danger', 'text-bg': 'bg', 'text-on-primary': 'onPrimary', 'text-on-primary-soft': 'onPrimarySoft', 'text-on-danger-soft': 'onDangerSoft', 'text-on-success-soft': 'onSuccessSoft', 'text-on-warning-soft': 'onWarningSoft', 'text-on-gold': 'onGold', 'text-on-accent': 'onAccent', 'text-nav-ink': 'navInk', 'text-nav-ink-muted': 'navInkMuted', 'text-primary': 'primary', 'text-accent': 'accent' };
const BG: Record<string, SemanticKey> = { 'bg-bg': 'bg', 'bg-surface': 'surface', 'bg-surface2': 'surface2', 'bg-primary': 'primary', 'bg-primary-soft': 'primarySoft', 'bg-accent': 'accent', 'bg-gold': 'gold', 'bg-danger': 'danger', 'bg-danger-soft': 'dangerSoft', 'bg-success-soft': 'successSoft', 'bg-warning-soft': 'warningSoft', 'bg-nav-bg': 'navBg', 'bg-nav-active-bg': 'navActiveBg' };
const STATE_BG = /^(hover|peer-checked|focus|focus-visible|active):(bg-[a-z0-9-]+)(?:\/\d+)?$/;
const bgToken = (c: string) => c.replace(/\/\d+$/, '');
function fgOf(n: HNode): SemanticKey {
  for (const a of ancestors(n)) { for (const c of classesOf(a)) if (TEXT[c]) return TEXT[c]!; if (a.tag === 'a') return 'link'; }
  return 'ink';
}
function bgsOf(n: HNode): SemanticKey[] {
  let base: SemanticKey = 'bg'; let found = false; const extra = new Set<SemanticKey>();
  for (const a of ancestors(n)) for (const c of classesOf(a)) {
    const plain = BG[bgToken(c)]; if (plain && !found) { base = plain; found = true; }
    const m = STATE_BG.exec(c); if (m && BG[m[2]!]) extra.add(BG[m[2]!]!);
  }
  return [base, ...extra];
}
const appOf = (n: HNode): 'criativoao' | 'crao' => (ancestors(n).find((a) => a.attrs['data-app'])?.attrs['data-app'] === 'crao' ? 'crao' : 'criativoao');
test('Contraste em contexto: todo o texto visível cumpre WCAG AA (4.5:1) com as cores REAIS (herdadas dos pais), nas 2 identidades × claro/escuro, incluindo estados hover/selecionado', () => {
  const fails: string[] = []; let checked = 0;
  for (const r of rendered) for (const n of walk(r.tree)) {
    const t = directText(n); if (!t) continue;
    if (ancestors(n).some((a) => a.attrs['aria-hidden'] === 'true' || classesOf(a).includes('sr-only') || 'disabled' in a.attrs)) continue;
    const fg = fgOf(n); const app = appOf(n);
    for (const mode of ['light', 'dark'] as const) for (const bg of bgsOf(n)) {
      checked++; const th = themes[app][mode]; const ratio = contrastRatio(th[fg], th[bg]);
      if (ratio < AA_TEXT) fails.push(`${r.name} [${app}/${mode}] "${t.slice(0, 28)}" cor=${fg} fundo=${bg} → ${ratio.toFixed(2)}`);
    }
  }
  assert.ok(checked >= 700, `poucas verificações: ${checked} (esperado ≥ 700: ~380 nós de texto × 2 modos)`);
  assert.deepEqual([...new Set(fails)], []);
});

// ---------------------------------------------------------------- acessibilidade estrutural
const PAGES_WITH_H1 = ['home-anonimo', 'home-a-carregar', 'home-erro', 'home-leitor', 'home-escritor', 'conta-leitor', 'conta-escritor-erro', 'conta-sem-sessao', 'conta-a-verificar-sessao', 'conta-erro-de-rede', 'crao-so-para-escritores', 'crao-painel', 'nao-encontrada', 'erro-inesperado', 'guia-de-estilo'];
test('A11y: cada página tem exatamente uma h1 e cabeçalhos sem saltos de nível', () => {
  for (const r of rendered.filter((x) => PAGES_WITH_H1.includes(x.name))) {
    const hs = find(r.tree, (n) => /^h[1-6]$/.test(n.tag)); const levels = hs.map((h) => Number(h.tag[1]));
    assert.equal(levels.filter((l) => l === 1).length, 1, `${r.name}: deve ter 1 h1, tem ${levels.filter((l) => l === 1).length}`);
    let prev = 0; for (const l of levels) { assert.ok(l <= prev + 1, `${r.name}: salto de h${prev} para h${l}`); prev = Math.max(prev, l); }
  }
});
test('A11y: ids únicos; label[for], aria-describedby e aria-labelledby apontam para ids que existem; todo o input tem label', () => {
  for (const r of rendered) {
    const ids = find(r.tree, (n) => 'id' in n.attrs).map((n) => n.attrs['id']!); assert.equal(new Set(ids).size, ids.length, `${r.name}: ids repetidos`);
    for (const n of walk(r.tree)) {
      if (n.tag === 'label' && n.attrs['for']) assert.ok(ids.includes(n.attrs['for']), `${r.name}: label for="${n.attrs['for']}" sem alvo`);
      for (const k of ['aria-describedby', 'aria-labelledby'] as const) if (n.attrs[k]) for (const id of n.attrs[k]!.split(/\s+/)) assert.ok(ids.includes(id), `${r.name}: ${k}="${id}" sem alvo`);
      if (n.tag === 'input' && n.attrs['type'] !== 'hidden') assert.ok(find(r.tree, (l) => l.tag === 'label' && l.attrs['for'] === n.attrs['id']).length === 1 || n.attrs['aria-label'], `${r.name}: input #${n.attrs['id']} sem label`);
    }
  }
});
test('A11y: botões e ligações têm nome acessível (texto visível, texto para leitores de ecrã ou aria-label); sem ligações vazias', () => {
  for (const r of rendered) for (const n of walk(r.tree)) {
    if (n.tag !== 'a' && n.tag !== 'button') continue;
    assert.ok(textOf(n).trim().length > 0 || n.attrs['aria-label'], `${r.name}: <${n.tag}> sem nome acessível`);
    if (n.tag === 'a') assert.ok(n.attrs['href'] && n.attrs['href'] !== '#', `${r.name}: <a> sem href útil`);
    if (n.tag === 'button') assert.ok(['button', 'submit', 'reset'].includes(n.attrs['type'] ?? ''), `${r.name}: <button> sem type`);
  }
});
test('A11y: só um <main> por página (nas molduras), SVG sempre decorativo, sem imagens sem alt', () => {
  for (const r of rendered.filter((x) => !x.name.startsWith('entrar') && !x.name.startsWith('registo'))) assert.ok(find(r.tree, (n) => n.tag === 'main').length <= 1, r.name);
  for (const r of rendered) { for (const s of find(r.tree, (n) => n.tag === 'svg')) assert.ok(s.attrs['aria-hidden'] === 'true' || s.attrs['role'] === 'img', `${r.name}: svg sem aria-hidden`); for (const i of find(r.tree, (n) => n.tag === 'img')) assert.ok('alt' in i.attrs, `${r.name}: img sem alt`); }
});

// ---------------------------------------------------------------- regras do projeto (código-fonte)
test('Projeto: sem emojis na interface (ícones só da biblioteca Lucide)', () => {
  const hits = code.filter((s) => /\p{Extended_Pictographic}/u.test(s.text)).map((s) => s.rel); assert.deepEqual(hits, []);
  for (const r of rendered) assert.ok(!/\p{Extended_Pictographic}/u.test(textOf(r.tree)), `${r.name}: emoji no texto`);
});
function openingTags(text: string, tag: string): string[] {
  const out: string[] = []; let i = 0;
  while ((i = text.indexOf(`<${tag}`, i)) !== -1) {
    const next = text[i + tag.length + 1]; if (next && /[A-Za-z0-9]/.test(next)) { i++; continue; }
    let depth = 0; let j = i + tag.length + 1;
    for (; j < text.length; j++) { const c = text[j]; if (c === '{') depth++; else if (c === '}') depth--; else if (c === '>' && depth === 0 && text[j - 1] !== '=') break; }
    out.push(text.slice(i, j + 1)); i = j;
  }
  return out;
}
test('Projeto: todo o <button> do código tem type; sem href="#"; sem handlers vazios; sem alert()/confirm()/console', () => {
  for (const s of code) {
    for (const t of openingTags(s.text, 'button')) assert.match(t, /\btype=/, `${s.rel}: <button> sem type`);
    assert.ok(!/href=["']#["']/.test(s.text), `${s.rel}: href="#"`);
    if (!s.rel.includes('StyleGuide')) assert.ok(!/on[A-Z]\w+=\{\s*\(\)\s*=>\s*(\{\s*\}|undefined|null)\s*\}/.test(s.text), `${s.rel}: handler vazio (botão sem ação)`);
    assert.ok(!/\b(alert|confirm|prompt)\(/.test(s.text), `${s.rel}: diálogo nativo`); assert.ok(!/console\./.test(s.text), `${s.rel}: console.*`);
    assert.ok(!/lorem ipsum|\bTODO\b|FIXME/i.test(s.text), `${s.rel}: texto provisório`);
  }
});
test('Projeto: dangerouslySetInnerHTML só no layout (script de tema); localStorage só no tema; variáveis de ambiente só NEXT_PUBLIC_*/NODE_ENV', () => {
  for (const s of code) {
    if (s.text.includes('dangerouslySetInnerHTML')) assert.equal(s.rel, path.join('app', 'layout.tsx'));
    if (/localStorage/.test(s.text)) assert.ok(['lib/theme.ts', 'components/shell/ThemeToggle.tsx'].includes(s.rel.split(path.sep).join('/')), `${s.rel}: localStorage fora do tema`);
    for (const m of s.text.matchAll(/process\.env\[?\.?['"]?([A-Z_]+)/g)) assert.match(m[1]!, /^(NEXT_PUBLIC_[A-Z_]+|NODE_ENV)$/, `${s.rel}: variável de ambiente ${m[1]} no código do browser`);
  }
});
test('Projeto: todas as ligações internas (href) apontam para rotas que EXISTEM; todas as rotas têm página', () => {
  const known = new Set<string>([...Object.values(ROUTES), '/design']);
  const pages = (() => { const out: string[] = []; const visit = (d: string) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) visit(p); else if (e.name === 'page.tsx') out.push(p); } }; visit(path.join(SRC, 'app')); return out; })();
  const routeOf = (p: string) => { const segs = path.relative(path.join(SRC, 'app'), path.dirname(p)).split(path.sep).filter((s) => s && !/^\(.*\)$/.test(s)); return `/${segs.join('/')}`; };
  const routes = new Set(pages.map(routeOf));
  for (const r of Object.values(ROUTES)) assert.ok(routes.has(r), `a rota ${r} não tem app/**/page.tsx`);
  for (const r of routes) assert.ok(known.has(r), `página ${r} fora de ROUTES`);
  for (const s of code) for (const m of s.text.matchAll(/href=["'](\/[^"'#?]*)/g)) assert.ok(known.has(m[1]!), `${s.rel}: href="${m[1]}" aponta para uma página inexistente`);
  for (const r of rendered) for (const a of find(r.tree, (n) => n.tag === 'a')) { const h = a.attrs['href']!; if (h.startsWith('/')) assert.ok(known.has(h.split(/[?#]/)[0]!), `${r.name}: link morto ${h}`); }
});
test('Projeto: o guia de estilo só existe em desenvolvimento (404 em produção); páginas privadas não são indexáveis', () => {
  assert.match(readFileSync(path.join(SRC, 'app/design/page.tsx'), 'utf8'), /NODE_ENV === 'production'\) notFound\(\)/);
  for (const f of ['app/(site)/conta/page.tsx', 'app/(auth)/entrar/page.tsx', 'app/(auth)/registo/page.tsx', 'app/crao/layout.tsx']) assert.match(readFileSync(path.join(SRC, f), 'utf8'), /index: false/, `${f} deve ter robots noindex`);
});
test('PWA: manifesto válido e ícones referenciados existem', () => {
  const m = JSON.parse(readFileSync(path.join(WEB, 'public/manifest.webmanifest'), 'utf8')) as { name: string; start_url: string; display: string; icons: Array<{ src: string; sizes: string; purpose: string }>; theme_color: string };
  assert.equal(m.display, 'standalone'); assert.equal(m.start_url, '/'); assert.match(m.theme_color, /^#[0-9A-Fa-f]{6}$/);
  for (const i of m.icons) assert.ok(existsSync(path.join(WEB, 'public', i.src)), `ícone em falta: ${i.src}`);
  assert.ok(m.icons.some((i) => i.purpose === 'maskable') && m.icons.some((i) => i.sizes === '512x512' && i.purpose === 'any') && m.icons.some((i) => i.sizes === '192x192'));
});
