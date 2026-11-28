// Armazenamento de ficheiros (Cloudflare R2, compatível com S3).
// - Chaves construídas só por funções que validam UUIDs: não há caminhos vindos do cliente.
// - Sem credenciais => NotConfiguredStorage: todas as operações falham com 503 (nada é simulado).
// - Bucket público: capas/banners/avatares. Bucket privado: imagens de capítulos, só por URL assinada.
import { storageNotConfigured } from './errors.ts';
import type { StorageConfig } from './config.ts';

export type BucketKind = 'public' | 'private';
export interface PutOptions { contentType: string; cacheControl?: string }
export interface ObjectStorage {
  readonly configured: boolean;
  bucketName(kind: BucketKind): string;
  put(kind: BucketKind, key: string, body: Uint8Array, opts: PutOptions): Promise<void>;
  head(kind: BucketKind, key: string): Promise<{ size: number } | null>;
  delete(kind: BucketKind, key: string): Promise<void>;
  /** Só para o bucket privado. A API só deve chamar isto depois de verificar o acesso ao capítulo. */
  signedGetUrl(key: string, ttlSeconds?: number): Promise<string>;
  publicUrl(key: string): string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const SAFE_KEY_RE = /^[a-z0-9][a-z0-9/_.@-]*$/;

function uuid(v: string, label: string): string {
  const x = v.toLowerCase();
  if (!UUID_RE.test(x)) throw new Error(`${label} inválido para chave de objeto`);
  return x;
}

export function assertSafeKey(key: string): string {
  if (key.length === 0 || key.length > 300 || !SAFE_KEY_RE.test(key) || key.includes('..') || key.includes('//') || key.endsWith('/')) {
    throw new Error('Chave de objeto insegura');
  }
  return key;
}

export const keys = {
  cover: (workId: string, assetId: string, hash8: string) => {
    if (!/^[0-9a-f]{8}$/.test(hash8)) throw new Error('hash8 inválido');
    return assertSafeKey(`covers/${uuid(workId, 'workId')}/${uuid(assetId, 'assetId')}-${hash8}.webp`);
  },
  banner: (userId: string, assetId: string) => assertSafeKey(`banners/${uuid(userId, 'userId')}/${uuid(assetId, 'assetId')}.webp`),
  avatar: (userId: string, assetId: string) => assertSafeKey(`avatars/${uuid(userId, 'userId')}/${uuid(assetId, 'assetId')}.webp`),
  chapterImage: (workId: string, chapterId: string, assetId: string) =>
    assertSafeKey(`works/${uuid(workId, 'workId')}/chapters/${uuid(chapterId, 'chapterId')}/${uuid(assetId, 'assetId')}.webp`),
  /** "a/b/x.webp" + "1200" => "a/b/x@1200.webp" */
  variant: (baseKey: string, name: string) => {
    if (!/^[a-z0-9]{1,12}$/.test(name)) throw new Error('nome de variante inválido');
    return assertSafeKey(baseKey.replace(/\.webp$/, `@${name}.webp`));
  },
};

export class NotConfiguredStorage implements ObjectStorage {
  readonly configured = false;
  bucketName(): string { throw storageNotConfigured(); }
  async put(): Promise<void> { throw storageNotConfigured(); }
  async head(): Promise<{ size: number } | null> { throw storageNotConfigured(); }
  async delete(): Promise<void> { throw storageNotConfigured(); }
  async signedGetUrl(): Promise<string> { throw storageNotConfigured(); }
  publicUrl(): string { throw storageNotConfigured(); }
}

// Tipos mínimos do AWS SDK que usamos (o pacote real é carregado dinamicamente).
type S3Cmd = object;
interface S3ClientLike { send(cmd: S3Cmd): Promise<{ ContentLength?: number }> }
interface S3Module {
  S3Client: new (o: { region: string; endpoint: string; credentials: { accessKeyId: string; secretAccessKey: string } }) => S3ClientLike;
  PutObjectCommand: new (o: Record<string, unknown>) => S3Cmd;
  HeadObjectCommand: new (o: Record<string, unknown>) => S3Cmd;
  DeleteObjectCommand: new (o: Record<string, unknown>) => S3Cmd;
  GetObjectCommand: new (o: Record<string, unknown>) => S3Cmd;
}
interface PresignModule { getSignedUrl(client: S3ClientLike, cmd: S3Cmd, o: { expiresIn: number }): Promise<string> }

export class S3Storage implements ObjectStorage {
  readonly configured = true;
  readonly #cfg: StorageConfig; readonly #client: S3ClientLike; readonly #s3: S3Module; readonly #presign: PresignModule;
  constructor(cfg: StorageConfig, s3: S3Module, presign: PresignModule) {
    this.#cfg = cfg; this.#s3 = s3; this.#presign = presign;
    this.#client = new s3.S3Client({ region: 'auto', endpoint: cfg.endpoint, credentials: { accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey } });
  }
  bucketName(kind: BucketKind): string { return kind === 'public' ? this.#cfg.bucketPublic : this.#cfg.bucketPrivate; }
  async put(kind: BucketKind, key: string, body: Uint8Array, opts: PutOptions): Promise<void> {
    await this.#client.send(new this.#s3.PutObjectCommand({
      Bucket: this.bucketName(kind), Key: assertSafeKey(key), Body: body, ContentType: opts.contentType,
      CacheControl: opts.cacheControl ?? (kind === 'public' ? 'public, max-age=31536000, immutable' : 'private, max-age=0, no-store'),
    }));
  }
  async head(kind: BucketKind, key: string): Promise<{ size: number } | null> {
    try {
      const r = await this.#client.send(new this.#s3.HeadObjectCommand({ Bucket: this.bucketName(kind), Key: assertSafeKey(key) }));
      return { size: r.ContentLength ?? 0 };
    } catch (e) {
      const err = e as { name?: string; $metadata?: { httpStatusCode?: number } };
      if (err.name === 'NotFound' || err.$metadata?.httpStatusCode === 404) return null;
      throw e;
    }
  }
  async delete(kind: BucketKind, key: string): Promise<void> {
    await this.#client.send(new this.#s3.DeleteObjectCommand({ Bucket: this.bucketName(kind), Key: assertSafeKey(key) }));
  }
  signedGetUrl(key: string, ttlSeconds?: number): Promise<string> {
    return this.#presign.getSignedUrl(this.#client, new this.#s3.GetObjectCommand({ Bucket: this.#cfg.bucketPrivate, Key: assertSafeKey(key) }), { expiresIn: ttlSeconds ?? this.#cfg.signedUrlTtlSeconds });
  }
  publicUrl(key: string): string { return `${this.#cfg.publicBaseUrl}/${assertSafeKey(key)}`; }
}

export async function createStorage(cfg: StorageConfig): Promise<ObjectStorage> {
  if (!cfg.configured) return new NotConfiguredStorage();
  const s3 = (await import('@aws-sdk/client-s3')) as unknown as S3Module;
  const presign = (await import('@aws-sdk/s3-request-presigner')) as unknown as PresignModule;
  return new S3Storage(cfg, s3, presign);
}
