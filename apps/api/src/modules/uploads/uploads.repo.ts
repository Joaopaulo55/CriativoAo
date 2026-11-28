// SQL do módulo de uploads. NÃO EXECUTADO (precisa de PostgreSQL real).
import type { Db } from '../../lib/db.ts';
import type { NewAsset, UploadsRepo } from './uploads.service.ts';

export function createUploadsRepo(db: Db): UploadsRepo {
  return {
    async getWorkOwner(workId) {
      const r = await db.query<{ author_id: string }>('SELECT author_id FROM works WHERE id = $1 AND deleted_at IS NULL', [workId]);
      return r.rows[0] ? { authorId: r.rows[0].author_id } : null;
    },
    async getChapterOwner(chapterId) {
      const r = await db.query<{ work_id: string; author_id: string }>(
        `SELECT c.work_id, w.author_id FROM chapters c JOIN works w ON w.id = c.work_id
          WHERE c.id = $1 AND c.deleted_at IS NULL AND w.deleted_at IS NULL`, [chapterId]);
      return r.rows[0] ? { workId: r.rows[0].work_id, authorId: r.rows[0].author_id } : null;
    },
    async insertAsset(a: NewAsset) {
      await db.query(
        `INSERT INTO assets (id, owner_id, purpose, visibility, bucket, object_key, mime_type, byte_size, width, height, sha256, alt_text, status, work_id, chapter_id, confirmed_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'ready',$13,$14, now())`,
        [a.id, a.ownerId, a.purpose, a.visibility, a.bucket, a.objectKey, a.mimeType, a.byteSize, a.width, a.height, a.sha256, a.altText, a.workId, a.chapterId]);
    },
  };
}
