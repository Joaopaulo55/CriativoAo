// Escreve apps/web/src/styles/tokens.css. Uso: npm run tokens --workspace @criativoao/shared
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import { generateTailwindTheme, generateTokensCss } from './css.ts';

const target = fileURLToPath(new URL('../../../../apps/web/src/styles/tokens.css', import.meta.url));
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, generateTokensCss(), 'utf8');
writeFileSync(target.replace('tokens.css', 'tailwind-theme.json'), generateTailwindTheme(), 'utf8');
console.log(`escrito: ${target} e tailwind-theme.json`);
