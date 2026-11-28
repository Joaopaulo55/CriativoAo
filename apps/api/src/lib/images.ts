// Validação e processamento de imagens enviadas. NUNCA se guarda o ficheiro original do cliente:
// o resultado é sempre uma recodificação WebP (sem metadados EXIF/GPS, sem dados anexados).
import { createHash } from 'node:crypto';
import { AppError, unprocessable } from './errors.ts';

export type ImagePurpose = 'avatar' | 'banner' | 'cover' | 'chapter_image';
export type ImageMime = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/avif';
export interface ImageVariant { name: string; width: number; height: number; bytes: Buffer }
export interface ProcessedImage { mime: 'image/webp'; width: number; height: number; bytes: Buffer; sha256: Buffer; variants: ImageVariant[] }
export interface ProcessOptions { purpose: ImagePurpose; maxBytes: number; maxPixels: number; allowedMime: readonly string[] }

/** Deteta o tipo pelos primeiros bytes (ignora extensão e Content-Type do cliente). */
export function sniffImageType(b: Uint8Array): ImageMime | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v)) return 'image/png';
  if (b.length >= 12 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP') return 'image/webp';
  if (b.length >= 12 && ascii(b, 4, 8) === 'ftyp' && ['avif', 'avis'].includes(ascii(b, 8, 12))) return 'image/avif';
  return null;
}
const ascii = (b: Uint8Array, from: number, to: number) => String.fromCharCode(...b.subarray(from, to));

interface SharpLike {
  metadata(): Promise<{ width?: number; height?: number; pages?: number }>;
  rotate(): SharpLike;
  resize(o: Record<string, unknown>): SharpLike;
  webp(o: Record<string, unknown>): SharpLike;
  toBuffer(o: { resolveWithObject: true }): Promise<{ data: Buffer; info: { width: number; height: number } }>;
}
type SharpFactory = (input: Uint8Array, o?: Record<string, unknown>) => SharpLike;

async function loadSharp(): Promise<SharpFactory> {
  const m = (await import('sharp')) as unknown as { default?: SharpFactory };
  if (!m.default) throw new Error('Pacote "sharp" não encontrado: execute npm install.');
  return m.default;
}

const WEBP = { quality: 82, effort: 4 };

export async function processImage(input: Uint8Array, opts: ProcessOptions): Promise<ProcessedImage> {
  if (input.length === 0) throw new AppError(415, 'unsupported_media_type', 'Ficheiro vazio.');
  if (input.length > opts.maxBytes) throw new AppError(413, 'file_too_large', `O ficheiro excede o limite de ${Math.floor(opts.maxBytes / 1048576)} MiB.`);
  const mime = sniffImageType(input);
  if (!mime || !opts.allowedMime.includes(mime)) throw new AppError(415, 'unsupported_media_type', 'Tipo de ficheiro não suportado. Use JPEG, PNG, WebP ou AVIF.');

  const sharp = await loadSharp();
  const open = () => sharp(input, { limitInputPixels: opts.maxPixels, failOn: 'warning' });
  let meta: { width?: number; height?: number; pages?: number };
  try { meta = await open().metadata(); } catch { throw unprocessable('Imagem corrompida ou ilegível.'); }
  if (!meta.width || !meta.height) throw unprocessable('Imagem corrompida ou ilegível.');
  if (meta.width * meta.height > opts.maxPixels) throw unprocessable('A imagem tem demasiados píxeis.', { maxPixels: opts.maxPixels });
  if ((meta.pages ?? 1) > 1) throw new AppError(415, 'unsupported_media_type', 'Imagens animadas não são suportadas.');

  const encode = async (resize: Record<string, unknown>) => {
    try {
      const { data, info } = await open().rotate().resize(resize).webp(WEBP).toBuffer({ resolveWithObject: true });
      return { data, width: info.width, height: info.height };
    } catch { throw unprocessable('Não foi possível processar a imagem (corrompida?).'); }
  };

  let main: { data: Buffer; width: number; height: number };
  const variants: ImageVariant[] = [];
  switch (opts.purpose) {
    case 'avatar': main = await encode({ width: 256, height: 256, fit: 'cover', position: 'centre' }); break;
    case 'banner': main = await encode({ width: 1600, height: 500, fit: 'cover', position: 'centre' }); break;
    case 'cover': {
      main = await encode({ width: 800, height: 1200, fit: 'inside', withoutEnlargement: true });
      const t = await encode({ width: 320, fit: 'inside', withoutEnlargement: true });
      if (t.width < main.width) variants.push({ name: '320', width: t.width, height: t.height, bytes: t.data });
      break;
    }
    case 'chapter_image': {
      main = await encode({ width: 2000, fit: 'inside', withoutEnlargement: true });
      for (const w of [1200, 640]) {
        if (main.width > w) { const v = await encode({ width: w, fit: 'inside', withoutEnlargement: true }); variants.push({ name: String(w), width: v.width, height: v.height, bytes: v.data }); }
      }
      break;
    }
  }
  return { mime: 'image/webp', width: main.width, height: main.height, bytes: main.data, sha256: createHash('sha256').update(main.data).digest(), variants };
}
