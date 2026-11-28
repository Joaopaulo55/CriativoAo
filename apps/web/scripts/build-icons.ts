// Gera os ícones da PWA e o favicon a partir da geometria ÚNICA do logótipo (packages/shared/src/design/logo.ts).
// Uso: npm run icons --workspace @criativoao/web   (precisa do pacote "sharp")
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { logoSvg } from '@criativoao/shared/design';

const web = (p: string) => fileURLToPath(new URL(`../${p}`, import.meta.url));
mkdirSync(web('public/icons'), { recursive: true });

async function png(svg: string, size: number, out: string): Promise<void> {
  // density alta => rasterização nítida antes de reduzir
  await sharp(Buffer.from(svg), { density: 576 }).resize(size, size).png({ compressionLevel: 9 }).toFile(out);
}

const any = logoSvg('criativoao');
const maskable = logoSvg('criativoao', { maskable: true });
await png(any, 192, web('public/icons/icon-192.png'));
await png(any, 512, web('public/icons/icon-512.png'));
await png(maskable, 512, web('public/icons/icon-maskable-512.png'));
await png(maskable, 180, web('src/app/apple-icon.png')); // iOS aplica a sua própria máscara: sem cantos transparentes
writeFileSync(web('src/app/icon.svg'), any + '\n', 'utf8');
console.log('ícones gerados: icon-192, icon-512, icon-maskable-512, apple-icon (180), icon.svg');
