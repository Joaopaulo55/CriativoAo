import type { BucketKind, ObjectStorage, PutOptions } from '../../src/lib/storage.ts';
import { assertSafeKey } from '../../src/lib/storage.ts';

export class MemoryStorage implements ObjectStorage {
  readonly configured = true;
  objects = new Map<string, { body: Buffer; opts: PutOptions }>();
  failNextPut = false;
  bucketName(kind: BucketKind) { return kind === 'public' ? 'test-public' : 'test-private'; }
  async put(kind: BucketKind, key: string, body: Uint8Array, opts: PutOptions) {
    if (this.failNextPut) { this.failNextPut = false; throw new Error('put falhou'); }
    this.objects.set(`${kind}:${assertSafeKey(key)}`, { body: Buffer.from(body), opts });
  }
  async head(kind: BucketKind, key: string) { const o = this.objects.get(`${kind}:${key}`); return o ? { size: o.body.length } : null; }
  async delete(kind: BucketKind, key: string) { this.objects.delete(`${kind}:${key}`); }
  async signedGetUrl(key: string, ttl = 7200) { return `https://signed.test/${assertSafeKey(key)}?exp=${ttl}&sig=fake`; }
  publicUrl(key: string) { return `https://media.test/${assertSafeKey(key)}`; }
}
