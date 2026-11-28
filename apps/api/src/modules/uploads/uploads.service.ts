// Upload de imagens: autorização -> validação/recodificação -> R2 -> registo em "assets".
// Sem R2 configurado devolve 503 (nunca simula sucesso). Nada é guardado em disco.
import { randomUUID } from 'node:crypto';
import { forbidden, notFound, rateLimited, storageNotConfigured, validationError } from '../../lib/errors.ts';
import { processImage } from '../../lib/images.ts';
import type { ImagePurpose } from '../../lib/images.ts';
import type { RateLimiter } from '../../lib/rate-limit.ts';
import { keys } from '../../lib/storage.ts';
import type { BucketKind, ObjectStorage } from '../../lib/storage.ts';
import type { Principal, UploadedFile } from '../../http/types.ts';

export interface NewAsset {
  id: string; ownerId: string; purpose: ImagePurpose; visibility: 'public' | 'private'; bucket: string; objectKey: string; mimeType: 'image/webp';
  byteSize: number; width: number; height: number; sha256: Buffer; altText: string | null; workId: string | null; chapterId: string | null;
}
export interface UploadsRepo {
  getWorkOwner(workId: string): Promise<{ authorId: string } | null>;
  getChapterOwner(chapterId: string): Promise<{ workId: string; authorId: string } | null>;
  insertAsset(a: NewAsset): Promise<void>;
}
export interface UploadResult { assetId: string; purpose: ImagePurpose; width: number; height: number; url: string | null }

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PURPOSES: readonly ImagePurpose[] = ['avatar', 'banner', 'cover', 'chapter_image'];

export function createUploadsService(d: {
  repo: UploadsRepo; storage: ObjectStorage; limiter: RateLimiter;
  limits: { maxBytes: number; maxPixels: number; allowedMime: readonly string[] }; newId?: () => string;
}) {
  const newId = d.newId ?? randomUUID;
  return {
    async uploadImage(p: Principal, fields: Record<string, unknown>, file: UploadedFile): Promise<UploadResult> {
      const purpose = String(fields['purpose'] ?? '') as ImagePurpose;
      if (!PURPOSES.includes(purpose)) throw validationError('Finalidade inválida.', { purpose: `Use um de: ${PURPOSES.join(', ')}` });
      if (!d.storage.configured) throw storageNotConfigured(); // 503: nunca se simula um upload bem-sucedido
      const workIdRaw = typeof fields['workId'] === 'string' ? fields['workId'] : null;
      const chapterIdRaw = typeof fields['chapterId'] === 'string' ? fields['chapterId'] : null;
      for (const [k, v] of [['workId', workIdRaw], ['chapterId', chapterIdRaw]] as const) if (v !== null && !UUID_RE.test(v)) throw validationError('Identificador inválido.', { [k]: 'UUID inválido.' });
      const altText = typeof fields['altText'] === 'string' ? fields['altText'].trim().slice(0, 300) || null : null;

      // 1) Autorização ANTES de gastar CPU a processar a imagem. Obras/capítulos alheios => 404 (não revela existência).
      const isAuthor = p.roles.includes('author');
      let workId: string | null = null; let chapterId: string | null = null;
      if (purpose === 'banner' && !isAuthor) throw forbidden('Apenas escritores podem enviar banners.');
      if (purpose === 'cover') {
        if (!isAuthor) throw forbidden('Apenas escritores podem enviar capas.');
        if (!workIdRaw) throw validationError('workId é obrigatório para capas.', { workId: 'Obrigatório.' });
        const w = await d.repo.getWorkOwner(workIdRaw.toLowerCase());
        if (!w || w.authorId !== p.userId) throw notFound('Obra não encontrada.');
        workId = workIdRaw.toLowerCase();
      }
      if (purpose === 'chapter_image') {
        if (!isAuthor) throw forbidden('Apenas escritores podem enviar imagens de capítulos.');
        if (!chapterIdRaw) throw validationError('chapterId é obrigatório para imagens de capítulos.', { chapterId: 'Obrigatório.' });
        const c = await d.repo.getChapterOwner(chapterIdRaw.toLowerCase());
        if (!c || c.authorId !== p.userId) throw notFound('Capítulo não encontrado.');
        if (workIdRaw && workIdRaw.toLowerCase() !== c.workId) throw validationError('O capítulo não pertence a esta obra.', { workId: 'Não corresponde ao capítulo.' });
        workId = c.workId; chapterId = chapterIdRaw.toLowerCase();
      }
      const rl = d.limiter.hit(`up:${p.userId}`);
      if (!rl.allowed) throw rateLimited(rl.retryAfterSeconds);

      // 2) Validação e recodificação (415/413/422 controlados)
      const img = await processImage(file.buffer, { purpose, maxBytes: d.limits.maxBytes, maxPixels: d.limits.maxPixels, allowedMime: d.limits.allowedMime });

      // 3) Chaves e bucket por finalidade
      const assetId = newId();
      const kind: BucketKind = purpose === 'chapter_image' ? 'private' : 'public';
      const baseKey = purpose === 'cover' ? keys.cover(workId!, assetId, img.sha256.toString('hex').slice(0, 8))
        : purpose === 'banner' ? keys.banner(p.userId, assetId)
        : purpose === 'avatar' ? keys.avatar(p.userId, assetId)
        : keys.chapterImage(workId!, chapterId!, assetId);

      // 4) Escrita no R2; se algo falhar, não deixar ficheiros soltos
      const written: string[] = [];
      try {
        await d.storage.put(kind, baseKey, img.bytes, { contentType: img.mime }); written.push(baseKey);
        for (const v of img.variants) { const k = keys.variant(baseKey, v.name); await d.storage.put(kind, k, v.bytes, { contentType: img.mime }); written.push(k); }
        await d.repo.insertAsset({
          id: assetId, ownerId: p.userId, purpose, visibility: kind === 'public' ? 'public' : 'private', bucket: d.storage.bucketName(kind), objectKey: baseKey,
          mimeType: 'image/webp', byteSize: img.bytes.length, width: img.width, height: img.height, sha256: img.sha256, altText, workId, chapterId,
        });
      } catch (e) {
        await Promise.allSettled(written.map((k) => d.storage.delete(kind, k))); // sem ficheiros soltos no R2
        throw e;
      }
      return { assetId, purpose, width: img.width, height: img.height, url: kind === 'public' ? d.storage.publicUrl(baseKey) : null };
    },
  };
}
export type UploadsService = ReturnType<typeof createUploadsService>;
