import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keys, assertSafeKey, NotConfiguredStorage, createStorage, S3Storage } from '../src/lib/storage.ts';
import { AppError } from '../src/lib/errors.ts';

const W = '11111111-1111-4111-8111-111111111111', C = '22222222-2222-4222-8222-222222222222', A = '33333333-3333-4333-b333-333333333333', U = '44444444-4444-4444-9444-444444444444';

test('chaves: formato esperado e UUIDs normalizados para minúsculas', () => {
  assert.equal(keys.cover(W, A, 'abcdef12'), `covers/${W}/${A}-abcdef12.webp`);
  assert.equal(keys.avatar(U.toUpperCase(), A), `avatars/${U}/${A}.webp`);
  assert.equal(keys.banner(U, A), `banners/${U}/${A}.webp`);
  const k = keys.chapterImage(W, C, A);
  assert.equal(k, `works/${W}/chapters/${C}/${A}.webp`);
  assert.equal(keys.variant(k, '1200'), `works/${W}/chapters/${C}/${A}@1200.webp`);
});
test('chaves: rejeitam ids que não são UUID (path traversal / injeção)', () => {
  for (const bad of ['../etc/passwd', W + '/../x', 'abc', '', `${W}\\x`, W + '%2e%2e']) {
    assert.throws(() => keys.avatar(bad, A), /inválido/); assert.throws(() => keys.chapterImage(W, bad, A), /inválido/);
  }
  assert.throws(() => keys.cover(W, A, 'XYZ'), /hash8/);
  assert.throws(() => keys.variant(keys.avatar(U, A), '../x'), /variante/);
});
test('assertSafeKey: bloqueia maiúsculas, "..", "//", espaços, barra inicial/final e comprimento excessivo', () => {
  for (const bad of ['', '/abs', 'a/../b', 'a//b', 'a b', 'A/b', 'a/', 'a?x=1', 'a#b', 'a'.repeat(301), 'ficheiro.exe;rm']) assert.throws(() => assertSafeKey(bad), /insegura/, `deveria rejeitar "${bad.slice(0, 20)}"`);
  assert.equal(assertSafeKey('covers/x/y-ab12cd34@320.webp'), 'covers/x/y-ab12cd34@320.webp');
});
test('NotConfiguredStorage: TODAS as operações falham com 503 storage_not_configured (nada simulado)', async () => {
  const s = new NotConfiguredStorage(); assert.equal(s.configured, false);
  const check = (e: unknown) => e instanceof AppError && e.status === 503 && e.code === 'storage_not_configured';
  await assert.rejects(() => s.put(), check); await assert.rejects(() => s.head(), check); await assert.rejects(() => s.delete(), check); await assert.rejects(() => s.signedGetUrl(), check);
  assert.throws(() => s.publicUrl(), check); assert.throws(() => s.bucketName(), check);
});
test('createStorage sem configuração devolve NotConfiguredStorage (sem importar o SDK)', async () => {
  const s = await createStorage({ configured: false, endpoint: '', accessKeyId: '', secretAccessKey: '', bucketPublic: '', bucketPrivate: '', publicBaseUrl: '', signedUrlTtlSeconds: 7200 });
  assert.ok(s instanceof NotConfiguredStorage);
});
test('S3Storage (com SDK simulado): buckets certos, cache por visibilidade, URL assinada só do bucket privado, 404 => null', async () => {
  const sent: { cmd: string; input: Record<string, unknown> }[] = [];
  const mk = (name: string) => class { input: Record<string, unknown>; constructor(i: Record<string, unknown>) { this.input = i; } get cmd() { return name; } };
  const s3 = {
    S3Client: class { o: unknown; constructor(o: unknown) { this.o = o; } async send(c: { cmd: string; input: Record<string, unknown> }) { sent.push({ cmd: c.cmd, input: c.input }); if (c.cmd === 'Head' && c.input['Key'] === 'works/missing.webp') { const e = new Error('nf') as Error & { name: string }; e.name = 'NotFound'; throw e; } return { ContentLength: 123 }; } },
    PutObjectCommand: mk('Put'), HeadObjectCommand: mk('Head'), DeleteObjectCommand: mk('Delete'), GetObjectCommand: mk('Get'),
  } as never;
  const presign = { async getSignedUrl(_c: unknown, cmd: { input: Record<string, unknown> }, o: { expiresIn: number }) { return `https://r2/${cmd.input['Bucket']}/${cmd.input['Key']}?ttl=${o.expiresIn}`; } } as never;
  const cfg = { configured: true, endpoint: 'https://x', accessKeyId: 'k', secretAccessKey: 's', bucketPublic: 'pub', bucketPrivate: 'priv', publicBaseUrl: 'https://media.x.ao', signedUrlTtlSeconds: 7200 };
  const st = new S3Storage(cfg, s3, presign);
  await st.put('public', 'covers/a.webp', Buffer.from('x'), { contentType: 'image/webp' });
  await st.put('private', 'works/b.webp', Buffer.from('x'), { contentType: 'image/webp' });
  assert.equal(sent[0]!.input['Bucket'], 'pub'); assert.match(String(sent[0]!.input['CacheControl']), /immutable/);
  assert.equal(sent[1]!.input['Bucket'], 'priv'); assert.match(String(sent[1]!.input['CacheControl']), /no-store/);
  assert.equal(await st.signedGetUrl('works/b.webp'), 'https://r2/priv/works/b.webp?ttl=7200');
  assert.equal(await st.signedGetUrl('works/b.webp', 60), 'https://r2/priv/works/b.webp?ttl=60');
  assert.equal(st.publicUrl('covers/a.webp'), 'https://media.x.ao/covers/a.webp');
  assert.deepEqual(await st.head('private', 'works/b.webp'), { size: 123 }); assert.equal(await st.head('private', 'works/missing.webp'), null);
  await assert.rejects(() => st.put('public', '../x', Buffer.from('x'), { contentType: 'image/webp' }), /insegura/);
});
