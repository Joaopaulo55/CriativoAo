// Verifica os ícones gerados PIXEL A PIXEL (não basta existirem): tamanho, transparência, zona segura "maskable", cor da marca.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { logoBackground, logoSvg, palette } from '@criativoao/shared/design';
import { hexToRgb } from '@criativoao/shared/design';

const WEB = fileURLToPath(new URL('..', import.meta.url));
const file = (p: string) => `${WEB}${p}`;
async function pixels(p: string) {
  const { data, info } = await sharp(file(p)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const at = (x: number, y: number) => { const i = (Math.floor(y) * info.width + Math.floor(x)) * 4; return [data[i]!, data[i + 1]!, data[i + 2]!, data[i + 3]!] as const; };
  return { info, at, data };
}
const near = (a: readonly number[], rgb: [number, number, number], tol = 12) => [0, 1, 2].every((i) => Math.abs(a[i]! - rgb[i]!) <= tol);
const BG = hexToRgb(logoBackground('criativoao')); const PAGE = hexToRgb(palette.marfim[100]); const GOLD = hexToRgb(palette.dourado[400]);

test('PNGs: formato e dimensões exatos (192, 512, maskable 512, apple 180)', async () => {
  for (const [p, size] of [['public/icons/icon-192.png', 192], ['public/icons/icon-512.png', 512], ['public/icons/icon-maskable-512.png', 512], ['src/app/apple-icon.png', 180]] as const) {
    const m = await sharp(file(p)).metadata(); assert.deepEqual([m.format, m.width, m.height], ['png', size, size], p);
  }
});
test('ícone "any": cantos arredondados transparentes, centro opaco, páginas do livro em marfim e sol dourado nas posições do logótipo', async () => {
  const { info, at } = await pixels('public/icons/icon-512.png'); const k = info.width / 64;
  assert.equal(at(1, 1)[3], 0, 'canto transparente'); assert.equal(at(info.width - 2, info.height - 2)[3], 0);
  assert.equal(at(info.width / 2, info.height - 40)[3], 255, 'fundo opaco no interior');
  assert.ok(near(at(10 * k, 5 * k), BG), 'fundo terracota'); assert.ok(near(at(24 * k, 34 * k), PAGE), 'página do livro em marfim'); assert.ok(near(at(47 * k, 15 * k), GOLD), 'sol dourado');
});
test('ícone "maskable": TOTALMENTE opaco, sem cantos arredondados, e a margem de 10% só tem a cor de fundo (zona segura)', async () => {
  const { info, at, data } = await pixels('public/icons/icon-maskable-512.png');
  for (let i = 3; i < data.length; i += 4) assert.equal(data[i], 255, 'pixel transparente encontrado');
  assert.ok(near(at(0, 0), BG, 2) && near(at(info.width - 1, info.height - 1), BG, 2), 'canto com a cor de fundo');
  const m = Math.floor(info.width * 0.1);
  for (let y = 0; y < info.height; y += 3) for (let x = 0; x < info.width; x += 3) {
    if (x < m || y < m || x >= info.width - m || y >= info.height - m) assert.ok(near(at(x, y), BG, 6), `conteúdo na margem de segurança em (${x},${y})`);
  }
  const k = info.width / 64; assert.ok(near(at(27.04 * k, 33.24 * k), PAGE), 'desenho reduzido e centrado (página do livro)');
});
test('iOS (apple-icon): sem transparência', async () => {
  const { data } = await pixels('src/app/apple-icon.png'); for (let i = 3; i < data.length; i += 4) assert.equal(data[i], 255);
});
// Ficheiros que passam por certos ambientes de entrega podem receber um bloco <metadata> de proveniência (C2PA / Content Credentials).
// É inofensivo; a geometria é o que importa: comparamos sem esse bloco. `npm run icons` gera sempre o SVG limpo.
const withoutProvenance = (svg: string) => svg.replace(/<metadata>[\s\S]*?<\/metadata>/g, '').replace(/\sxmlns:c2pa="[^"]*"/g, '').trim();
test('favicon SVG == logótipo (mesma geometria dos PNG); SVG sem scripts nem referências externas', () => {
  const svg = withoutProvenance(readFileSync(file('src/app/icon.svg'), 'utf8')); assert.equal(svg, logoSvg('criativoao'));
  assert.ok(!/<script|href=|xlink|<image|onload/i.test(svg)); assert.ok(svg.length < 1500, 'favicon leve');
});
test('ícones diferentes por identidade: CRAO (verde) não é igual ao CriativoAO (terracota); ambos têm versão maskable válida', () => {
  assert.notEqual(logoSvg('crao'), logoSvg('criativoao')); assert.match(logoSvg('crao', { maskable: true }), /<g transform=/); assert.ok(!/rx=/.test(logoSvg('criativoao', { maskable: true })), 'maskable sem cantos arredondados');
});
