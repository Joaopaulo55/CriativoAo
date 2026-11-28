// Gera tokens.css a partir de tokens.ts. Variáveis em canais RGB ("R G B") para o Tailwind aplicar opacidade: rgb(var(--c-ink) / 0.5).
import { hexToRgb } from './contrast.ts';
import { SEMANTIC_KEYS, fonts, palette, themes } from './tokens.ts';
import type { AppName, Mode, ThemeTokens } from './tokens.ts';

export const kebab = (k: string): string => k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
export const cssVarName = (k: string): string => `--c-${kebab(k)}`;

function block(selector: string, t: ThemeTokens, mode: Mode, indent = ''): string {
  const lines = SEMANTIC_KEYS.map((k) => `${indent}  ${cssVarName(k)}: ${hexToRgb(t[k]).join(' ')};`);
  return `${indent}${selector} {\n${indent}  color-scheme: ${mode};\n${lines.join('\n')}\n${indent}}`;
}

/**
 * Seletores:
 *  - tema claro por omissão; escuro com prefers-color-scheme, salvo se o utilizador forçou claro (data-theme="light");
 *  - data-theme="dark" força escuro; data-app="criativoao|crao" no contentor escolhe a identidade.
 */
export function generateTokensCss(): string {
  const out: string[] = [
    '/* GERADO por packages/shared/src/design/build-css.ts a partir de tokens.ts. NÃO EDITAR À MÃO: npm run tokens --workspace @criativoao/shared */',
    ':root {',
    `  --font-display: ${fonts.display};`,
    `  --font-serif: ${fonts.serif};`,
    `  --font-sans: ${fonts.sans};`,
    '}',
    '',
    block(':root,\n[data-app="criativoao"]', themes.criativoao.light, 'light'),
    '',
    block('[data-app="crao"]', themes.crao.light, 'light'),
    '',
    '@media (prefers-color-scheme: dark) {',
    block(':root:not([data-theme="light"]),\n  :root:not([data-theme="light"]) [data-app="criativoao"]', themes.criativoao.dark, 'dark', '  '),
    block(':root:not([data-theme="light"]) [data-app="crao"]', themes.crao.dark, 'dark', '  '),
    '}',
    '',
    block(':root[data-theme="dark"],\n:root[data-theme="dark"] [data-app="criativoao"]', themes.criativoao.dark, 'dark'),
    '',
    block(':root[data-theme="dark"] [data-app="crao"]', themes.crao.dark, 'dark'),
    '',
  ];
  return out.join('\n');
}
export type { AppName };

/** Tema do Tailwind (JSON): cores semânticas via variáveis CSS + paleta bruta. Lido por tailwind.config.cjs (CommonJS, sem TypeScript). */
export function generateTailwindTheme(): string {
  const colors: Record<string, string | Record<string, string>> = { transparent: 'transparent', current: 'currentColor', white: palette.branco };
  for (const [name, scale] of Object.entries(palette)) if (typeof scale === 'object') colors[name] = { ...scale } as Record<string, string>;
  for (const k of SEMANTIC_KEYS) colors[kebab(k)] = `rgb(var(${cssVarName(k)}) / <alpha-value>)`;
  return JSON.stringify({ _comment: 'GERADO por build-css.ts a partir de tokens.ts. NÃO EDITAR.', colors, fontFamily: { display: fonts.display.split(', '), serif: fonts.serif.split(', '), sans: fonts.sans.split(', ') } }, null, 2) + '\n';
}
