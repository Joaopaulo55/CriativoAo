// Gera uma pré-visualização ESTÁTICA dos ecrãs (HTML autónomo, abre com duplo clique, sem servidor nem instalação).
// Usa os mesmos componentes e o CSS compilado de verdade pelo Tailwind. Os dados de utilizador são de EXEMPLO (só aqui).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { FIXTURES, render } from '../src/test-utils/fixtures';

export interface PreviewResult { files: string[]; index: string }
const FORM_FIXTURE = /^(entrar|registo)/;
const frame = (name: string, body: string) => FORM_FIXTURE.test(name)
  ? `<div data-app="criativoao" class="flex min-h-dvh justify-center bg-bg p-6 text-ink"><main class="w-full max-w-lg rounded-2xl border border-border bg-surface p-6 shadow-card sm:p-8">${body}</main></div>`
  : body;

export async function buildPreview(outDir: string, webRoot: string): Promise<PreviewResult> {
  const req = createRequire(path.join(webRoot, 'package.json'));
  const postcss = req('postcss'); const tailwind = req('tailwindcss'); const cfg = req(path.join(webRoot, 'tailwind.config.cjs'));
  const bodies = FIXTURES.map((f) => ({ name: f.name, body: frame(f.name, render(f.element)) }));
  const globals = readFileSync(path.join(webRoot, 'src/styles/globals.css'), 'utf8');
  const compiled = await postcss([tailwind({ ...cfg, content: [{ raw: bodies.map((b) => b.body).join('\n'), extension: 'html' }] })]).process(globals, { from: path.join(webRoot, 'src/styles/globals.css') });
  const css = `${readFileSync(path.join(webRoot, 'src/styles/tokens.css'), 'utf8')}\n${compiled.css}`;

  mkdirSync(outDir, { recursive: true }); const files: string[] = [];
  for (const b of bodies) for (const mode of ['light', 'dark'] as const) {
    const file = `${b.name}.${mode}.html`;
    writeFileSync(path.join(outDir, file), `<!doctype html>\n<html lang="pt-AO" data-theme="${mode}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${b.name} (${mode}) · pré-visualização</title><style>${css}</style></head><body>${b.body}</body></html>\n`, 'utf8');
    files.push(file);
  }
  const names = bodies.map((b) => b.name);
  const script = `
const pages = ${JSON.stringify(names)};
const frameEl = document.getElementById('f'), sel = document.getElementById('p'), box = document.getElementById('box');
let mode = 'light';
for (const n of pages) { const o = document.createElement('option'); o.value = n; o.textContent = n; sel.appendChild(o); }
function load() { frameEl.src = sel.value + '.' + mode + '.html'; }
sel.addEventListener('change', load);
for (const b of document.querySelectorAll('[data-w]')) b.addEventListener('click', () => { box.style.width = b.dataset.w; });
for (const b of document.querySelectorAll('[data-m]')) b.addEventListener('click', () => { mode = b.dataset.m; load(); });
load();`;
  const index = `<!doctype html>
<html lang="pt-AO"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>CriativoAO + CRAO · pré-visualização</title>
<style>body{font:14px/1.4 system-ui,sans-serif;margin:0;background:#f4f4f3;color:#181716}header{padding:12px 16px;background:#fff;border-bottom:1px solid #ddd;display:flex;flex-wrap:wrap;gap:8px;align-items:center}
select,button{font:inherit;padding:6px 10px;border:1px solid #888;border-radius:8px;background:#fff;cursor:pointer}small{color:#4e4c47;margin-left:auto}main{display:flex;justify-content:center;padding:16px}#box{width:1280px;max-width:100%;height:calc(100vh - 90px);background:#fff;border:1px solid #ccc;border-radius:8px;overflow:hidden}iframe{width:100%;height:100%;border:0}</style></head>
<body><header><label>Ecrã <select id="p"></select></label>
<button data-m="light" type="button">Claro</button><button data-m="dark" type="button">Escuro</button>
<button data-w="390px" type="button">Telemóvel</button><button data-w="768px" type="button">Tablet</button><button data-w="1280px" type="button">Computador</button>
<small>Pré-visualização estática com dados de EXEMPLO. Não é a aplicação.</small></header>
<main><div id="box"><iframe id="f" title="Pré-visualização do ecrã"></iframe></div></main>
<script>${script}</script></body></html>
`;
  writeFileSync(path.join(outDir, 'index.html'), index, 'utf8');
  return { files, index: 'index.html' };
}
