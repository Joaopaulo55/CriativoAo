import { test } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { createUploadsService } from '../src/modules/uploads/uploads.service.ts';
import type { NewAsset, UploadsRepo } from '../src/modules/uploads/uploads.service.ts';
import { uploadsRoutes } from '../src/modules/uploads/uploads.handlers.ts';
import { createDispatcher } from '../src/http/dispatcher.ts';
import type { Principal } from '../src/http/types.ts';
import { createRateLimiter } from '../src/lib/rate-limit.ts';
import { createLogger } from '../src/lib/logger.ts';
import { NotConfiguredStorage } from '../src/lib/storage.ts';
import { AppError } from '../src/lib/errors.ts';
import { generateSessionToken } from '../src/lib/tokens.ts';
import { MemoryStorage } from './helpers/memory-storage.ts';

const U_AUTHOR = '11111111-1111-4111-8111-111111111111', U_OTHER = '22222222-2222-4222-8222-222222222222', U_READER = '33333333-3333-4333-8333-333333333333';
const W_MINE = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', W_THEIRS = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', C_MINE = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', C_THEIRS = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const principal = (userId: string, roles: string[]): Principal => ({ userId, username: 'u', roles, permissions: new Set(), sessionId: 's', via: 'bearer' });
const author = principal(U_AUTHOR, ['reader', 'author']), reader = principal(U_READER, ['reader']);

function setup(o: { maxUploads?: number } = {}) {
  const storage = new MemoryStorage(); const assets: NewAsset[] = []; const flags = { failInsert: false };
  const repo: UploadsRepo = {
    async getWorkOwner(id) { return id === W_MINE ? { authorId: U_AUTHOR } : id === W_THEIRS ? { authorId: U_OTHER } : null; },
    async getChapterOwner(id) { return id === C_MINE ? { workId: W_MINE, authorId: U_AUTHOR } : id === C_THEIRS ? { workId: W_THEIRS, authorId: U_OTHER } : null; },
    async insertAsset(a) { if (flags.failInsert) throw new Error('BD em baixo'); assets.push(a); },
  };
  let n = 0; const newId = () => `eeeeeeee-eeee-4eee-8eee-${String(++n).padStart(12, '0')}`;
  const svc = createUploadsService({ repo, storage, limiter: createRateLimiter({ windowMs: 3_600_000, max: o.maxUploads ?? 100 }), limits: { maxBytes: 5 * 1048576, maxPixels: 40_000_000, allowedMime: ['image/jpeg', 'image/png', 'image/webp', 'image/avif'] }, newId });
  return { storage, assets, flags, svc };
}
const img = (w = 1200, h = 900) => sharp({ create: { width: w, height: h, channels: 3, background: { r: 10, g: 120, b: 90 } } }).jpeg().toBuffer();
const file = async (w?: number, h?: number) => ({ fieldName: 'file', filename: 'x.jpg', mimetype: 'image/jpeg', buffer: await img(w, h) });
const status = (e: unknown) => (e instanceof AppError ? `${e.status}:${e.code}` : String(e));

test('avatar (qualquer utilizador): bucket público, chave com o id do utilizador, URL devolvido, linha em assets', async () => {
  const s = setup(); const r = await s.svc.uploadImage(reader, { purpose: 'avatar' }, await file());
  assert.deepEqual([r.purpose, r.width, r.height], ['avatar', 256, 256]); assert.match(r.url!, new RegExp(`^https://media.test/avatars/${U_READER}/${r.assetId}\\.webp$`));
  assert.deepEqual([...s.storage.objects.keys()], [`public:avatars/${U_READER}/${r.assetId}.webp`]);
  const a = s.assets[0]!; assert.deepEqual([a.ownerId, a.visibility, a.bucket, a.mimeType, a.workId, a.chapterId], [U_READER, 'public', 'test-public', 'image/webp', null, null]);
  assert.equal(a.sha256.length, 32); assert.equal(a.byteSize, s.storage.objects.values().next().value!.body.length);
  assert.equal(s.storage.objects.values().next().value!.opts.contentType, 'image/webp');
});

test('capa de obra própria: público + miniatura 320 + hash8 na chave; URL público', async () => {
  const s = setup(); const r = await s.svc.uploadImage(author, { purpose: 'cover', workId: W_MINE.toUpperCase() }, await file(1600, 2400));
  const keys = [...s.storage.objects.keys()]; assert.equal(keys.length, 2); assert.ok(keys.every((k) => k.startsWith(`public:covers/${W_MINE}/`)));
  assert.ok(keys.some((k) => /-[0-9a-f]{8}\.webp$/.test(k)) && keys.some((k) => /-[0-9a-f]{8}@320\.webp$/.test(k)));
  assert.equal(s.assets[0]!.workId, W_MINE); assert.ok(r.url?.startsWith('https://media.test/covers/'));
});

test('imagem de capítulo: bucket PRIVADO, sem URL público, variantes 1200/640, work_id derivado do capítulo', async () => {
  const s = setup(); const r = await s.svc.uploadImage(author, { purpose: 'chapter_image', chapterId: C_MINE, altText: '  Mapa da cidade  ' }, await file(3000, 1500));
  assert.equal(r.url, null); const keys = [...s.storage.objects.keys()]; assert.equal(keys.length, 3); assert.ok(keys.every((k) => k.startsWith('private:works/')));
  const a = s.assets[0]!; assert.deepEqual([a.visibility, a.bucket, a.workId, a.chapterId, a.altText], ['private', 'test-private', W_MINE, C_MINE, 'Mapa da cidade']);
});

test('autorização por finalidade: leitor não envia capa/banner/imagem de capítulo (403)', async () => {
  const s = setup(); const f = await file();
  for (const body of [{ purpose: 'cover', workId: W_MINE }, { purpose: 'banner' }, { purpose: 'chapter_image', chapterId: C_MINE }]) assert.equal(status(await s.svc.uploadImage(reader, body, f).catch((e) => e)), '403:forbidden');
  assert.equal(s.storage.objects.size, 0); assert.equal(s.assets.length, 0);
});

test('obra/capítulo alheios ou inexistentes => 404 (não revela existência); capítulo de outra obra => 400', async () => {
  const s = setup(); const f = await file();
  for (const body of [{ purpose: 'cover', workId: W_THEIRS }, { purpose: 'cover', workId: 'ffffffff-ffff-4fff-8fff-ffffffffffff' }, { purpose: 'chapter_image', chapterId: C_THEIRS }]) assert.equal(status(await s.svc.uploadImage(author, body, f).catch((e) => e)), '404:not_found');
  assert.equal(status(await s.svc.uploadImage(author, { purpose: 'chapter_image', chapterId: C_MINE, workId: W_THEIRS }, f).catch((e) => e)), '400:validation_error');
  assert.equal(s.storage.objects.size, 0);
});

test('validação dos campos: finalidade, UUIDs, ids obrigatórios', async () => {
  const s = setup(); const f = await file();
  for (const body of [{}, { purpose: 'xyz' }, { purpose: 'cover' }, { purpose: 'cover', workId: '../etc' }, { purpose: 'chapter_image' }, { purpose: 'chapter_image', chapterId: 'abc' }]) assert.equal(status(await s.svc.uploadImage(author, body, f).catch((e) => e)), '400:validation_error', JSON.stringify(body));
});

test('ficheiros maus não chegam ao armazenamento: SVG/PDF (415), grande demais (413), corrompido (422)', async () => {
  const s = setup();
  const mk = (b: Buffer) => ({ fieldName: 'file', filename: 'x.png', mimetype: 'image/png', buffer: b });
  assert.equal(status(await s.svc.uploadImage(author, { purpose: 'avatar' }, mk(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>'))).catch((e) => e)), '415:unsupported_media_type');
  assert.equal(status(await s.svc.uploadImage(author, { purpose: 'avatar' }, mk(Buffer.from('%PDF-1.4'))).catch((e) => e)), '415:unsupported_media_type');
  assert.equal(status(await s.svc.uploadImage(author, { purpose: 'avatar' }, mk(Buffer.alloc(6 * 1048576, 0xff))).catch((e) => e)), '413:file_too_large');
  const good = await img(); assert.equal(status(await s.svc.uploadImage(author, { purpose: 'avatar' }, mk(good.subarray(0, 300))).catch((e) => e)), '422:unprocessable');
  assert.equal(s.storage.objects.size, 0); assert.equal(s.assets.length, 0);
});

test('sem R2 configurado => 503 storage_not_configured (nada simulado, nada gravado)', async () => {
  const repo: UploadsRepo = { getWorkOwner: async () => null, getChapterOwner: async () => null, insertAsset: async () => { throw new Error('não deve ser chamado'); } };
  const svc = createUploadsService({ repo, storage: new NotConfiguredStorage(), limiter: createRateLimiter({ windowMs: 1000, max: 10 }), limits: { maxBytes: 1e6, maxPixels: 1e7, allowedMime: ['image/jpeg'] } });
  assert.equal(status(await svc.uploadImage(author, { purpose: 'avatar' }, await file()).catch((e) => e)), '503:storage_not_configured');
});

test('falha ao gravar na BD => os objetos já enviados ao R2 são apagados (sem ficheiros soltos)', async () => {
  const s = setup(); s.flags.failInsert = true; const f = await file(3000, 1000);
  await assert.rejects(() => s.svc.uploadImage(author, { purpose: 'chapter_image', chapterId: C_MINE }, f), /BD em baixo/);
  assert.equal(s.storage.objects.size, 0);
});

test('falha ao gravar uma variante a meio => limpeza do que já foi escrito', async () => {
  const s = setup(); const orig = s.storage.put.bind(s.storage); let n = 0;
  s.storage.put = async (...a) => { if (++n === 2) throw new Error('R2 indisponível'); return orig(...a); };
  const f = await file(3000, 1000);
  await assert.rejects(() => s.svc.uploadImage(author, { purpose: 'chapter_image', chapterId: C_MINE }, f), /R2 indisponível/);
  assert.equal(s.storage.objects.size, 0); assert.equal(s.assets.length, 0);
});

test('limite de uploads por hora por utilizador => 429', async () => {
  const s = setup({ maxUploads: 2 }); const f = await file(300, 300);
  await s.svc.uploadImage(author, { purpose: 'avatar' }, f); await s.svc.uploadImage(author, { purpose: 'avatar' }, f);
  assert.equal(status(await s.svc.uploadImage(author, { purpose: 'avatar' }, f).catch((e) => e)), '429:rate_limited');
  await s.svc.uploadImage(reader, { purpose: 'avatar' }, f); // outro utilizador não é afetado
});

test('HTTP: a rota exige sessão (401), ficheiro obrigatório (400) e CSRF com cookie; Bearer funciona (201)', async () => {
  const s = setup(); const TOKEN = generateSessionToken();
  const d = createDispatcher({ routes: uploadsRoutes({ uploads: s.svc }), authenticate: async (t) => (t === TOKEN ? author : null), corsAllowedOrigins: ['https://www.x.ao'], cookieName: 'sid', production: true, logger: createLogger('error', () => {}) });
  const call = (o: object) => d.handle({ method: 'POST', path: '/v1/uploads/images', query: {}, headers: {}, body: { purpose: 'avatar' }, ip: '1.1.1.1', requestId: 'req-00000001', ...o });
  assert.equal((await call({ file: await file() })).status, 401);
  assert.equal((await call({ headers: { authorization: `Bearer ${TOKEN}` } })).status, 400);
  assert.equal((await call({ headers: { cookie: `sid=${TOKEN}` }, file: await file() })).status, 403);
  assert.equal((await call({ headers: { cookie: `sid=${TOKEN}`, origin: 'https://www.x.ao', 'x-requested-with': 'criativoao' }, file: await file() })).status, 201);
  const ok = await call({ headers: { authorization: `Bearer ${TOKEN}` }, file: await file() }); assert.equal(ok.status, 201); assert.equal((ok.body as any).data.purpose, 'avatar');
});
