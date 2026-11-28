import { test } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { sniffImageType, processImage } from '../src/lib/images.ts';
import { AppError } from '../src/lib/errors.ts';

const ALL = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
const opts = (purpose: 'avatar' | 'banner' | 'cover' | 'chapter_image', extra: Partial<{ maxBytes: number; maxPixels: number; allowedMime: string[] }> = {}) => ({ purpose, maxBytes: 10 * 1048576, maxPixels: 40_000_000, allowedMime: ALL, ...extra });
const solid = (w: number, h: number) => sharp({ create: { width: w, height: h, channels: 3, background: { r: 200, g: 80, b: 40 } } });
const jpeg = (w = 400, h = 300) => solid(w, h).jpeg().toBuffer();
const png = (w = 400, h = 300) => solid(w, h).png().toBuffer();
const rejects = (p: Promise<unknown>, status: number, code: string) => assert.rejects(p, (e: unknown) => e instanceof AppError && e.status === status && e.code === code, `esperado ${status} ${code}`);

test('sniff: reconhece JPEG/PNG/WebP/AVIF e rejeita o resto (GIF, SVG, PDF, HTML, vazio)', async () => {
  assert.equal(sniffImageType(await jpeg()), 'image/jpeg'); assert.equal(sniffImageType(await png()), 'image/png');
  assert.equal(sniffImageType(await solid(8, 8).webp().toBuffer()), 'image/webp');
  assert.equal(sniffImageType(await solid(16, 16).avif().toBuffer()), 'image/avif');
  for (const bad of ['GIF89a....', '<svg xmlns="http://www.w3.org/2000/svg"/>', '%PDF-1.7', '<html><script>x</script>', 'MZ\x90\x00']) assert.equal(sniffImageType(Buffer.from(bad)), null, bad.slice(0, 10));
  assert.equal(sniffImageType(new Uint8Array(0)), null);
});

test('avatar: 256x256 WebP; cover: cabe em 800x1200 + miniatura 320; sem ampliar imagens pequenas', async () => {
  const a = await processImage(await jpeg(1000, 600), opts('avatar'));
  assert.deepEqual([a.mime, a.width, a.height], ['image/webp', 256, 256]); assert.equal(sniffImageType(a.bytes), 'image/webp'); assert.equal(a.sha256.length, 32);
  const c = await processImage(await png(2400, 3600), opts('cover'));
  assert.ok(c.width <= 800 && c.height <= 1200 && c.width / c.height > 0.66 && c.width / c.height < 0.67);
  assert.deepEqual(c.variants.map((v) => [v.name, v.width]), [['320', 320]]);
  const small = await processImage(await png(200, 300), opts('cover'));
  assert.deepEqual([small.width, small.height], [200, 300], 'não amplia'); assert.equal(small.variants.length, 0);
});

test('banner 1600x500; chapter_image: largura máx. 2000 + variantes 1200 e 640 só quando a origem é maior', async () => {
  const b = await processImage(await jpeg(3000, 2000), opts('banner')); assert.deepEqual([b.width, b.height], [1600, 500]);
  const big = await processImage(await jpeg(3000, 1000), opts('chapter_image'));
  assert.equal(big.width, 2000); assert.deepEqual(big.variants.map((v) => v.name), ['1200', '640']); assert.equal(big.variants[1]!.width, 640);
  const mid = await processImage(await jpeg(900, 600), opts('chapter_image'));
  assert.equal(mid.width, 900); assert.deepEqual(mid.variants.map((v) => v.name), ['640']);
});

test('remove metadados EXIF (autor/copyright/GPS) da saída', async () => {
  const withExif = await solid(300, 200).withExif({ IFD0: { Copyright: 'SEGREDO-COPY', Artist: 'SEGREDO-ARTISTA' } }).jpeg().toBuffer();
  assert.ok((await sharp(withExif).metadata()).exif, 'pré-condição: o original tem EXIF');
  assert.ok(withExif.includes(Buffer.from('SEGREDO-ARTISTA')), 'pré-condição: o texto está nos bytes do original');
  const out = await processImage(withExif, opts('chapter_image'));
  assert.equal((await sharp(out.bytes).metadata()).exif, undefined);
  assert.ok(!out.bytes.includes(Buffer.from('SEGREDO-ARTISTA')) && !out.bytes.includes(Buffer.from('SEGREDO-COPY')));
});

test('aplica a orientação EXIF (rotação) antes de guardar', async () => {
  const rotated = await solid(200, 100).withMetadata({ orientation: 6 }).jpeg().toBuffer();
  const out = await processImage(rotated, opts('chapter_image'));
  assert.deepEqual([out.width, out.height], [100, 200]);
});

test('rejeita SVG, GIF, PDF, HTML e bytes aleatórios mesmo com extensão/mimetype enganadores (415)', async () => {
  for (const bad of ['<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', 'GIF89a\x01\x00\x01\x00', '%PDF-1.4 ...', '<html><body onload=x>', 'x'.repeat(500)]) {
    await rejects(processImage(Buffer.from(bad), opts('cover')), 415, 'unsupported_media_type');
  }
  await rejects(processImage(Buffer.from([]), opts('cover')), 415, 'unsupported_media_type');
});

test('tamanho: acima de maxBytes => 413 antes de decodificar', async () => {
  await rejects(processImage(await jpeg(), opts('cover', { maxBytes: 100 })), 413, 'file_too_large');
});

test('bomba de descompressão: demasiados píxeis => 422 (ficheiro pequeno, imagem enorme)', async () => {
  const bomb = await solid(3000, 3000).png({ compressionLevel: 9 }).toBuffer();
  assert.ok(bomb.length < 200_000, `pré-condição: o ficheiro é pequeno (${bomb.length} bytes)`);
  await rejects(processImage(bomb, opts('cover', { maxPixels: 4_000_000 })), 422, 'unprocessable');
});

test('imagem truncada/corrompida => erro controlado (nunca 500)', async () => {
  const good = await jpeg(800, 800);
  for (const cut of [0.3, 0.6, 0.9]) {
    await assert.rejects(processImage(good.subarray(0, Math.floor(good.length * cut)), opts('cover')), (e: unknown) => e instanceof AppError && [415, 422].includes(e.status));
  }
  const p = await png(); const corrupt = Buffer.from(p); corrupt.fill(0x41, 60, 120);
  await assert.rejects(processImage(corrupt, opts('cover')), (e: unknown) => e instanceof AppError && [415, 422].includes(e.status));
});

test('tipo não permitido pela configuração => 415 (ex.: AVIF desativado)', async () => {
  await rejects(processImage(await solid(16, 16).avif().toBuffer(), opts('cover', { allowedMime: ['image/jpeg', 'image/png'] })), 415, 'unsupported_media_type');
});

test('polyglot: PNG válido com HTML/script anexado => a saída recodificada não contém o payload', async () => {
  const evil = Buffer.concat([await png(), Buffer.from('<script>alert("pwned")</script><?php system($_GET[0]); ?>')]);
  const out = await processImage(evil, opts('chapter_image'));
  assert.ok(!out.bytes.includes(Buffer.from('<script>')) && !out.bytes.includes(Buffer.from('<?php')));
  assert.equal(sniffImageType(out.bytes), 'image/webp');
});

test('WebP animado é rejeitado (415)', async () => {
  const w = 40, h = 40, frame = Buffer.alloc(w * h * 3, 120), two = Buffer.concat([frame, Buffer.alloc(w * h * 3, 30)]);
  const animated = await sharp(two, { raw: { width: w, height: h * 2, channels: 3, pageHeight: h } }).webp().toBuffer();
  assert.ok(((await sharp(animated, { animated: true }).metadata()).pages ?? 1) > 1, 'pré-condição: é animado');
  await rejects(processImage(animated, opts('cover')), 415, 'unsupported_media_type');
});
