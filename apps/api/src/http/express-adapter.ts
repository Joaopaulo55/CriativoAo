// Adaptador fino Express <-> dispatcher. ÚNICA peça do servidor que NÃO foi executada nesta etapa
// (sem rede para instalar "express" e "busboy"): requer o teste de fumo descrito em docs/09.
import { randomUUID } from 'node:crypto';
import { AppError, toErrorResponse, validationError } from '../lib/errors.ts';
import type { Logger } from '../lib/logger.ts';
import { securityHeaders } from './dispatcher.ts';
import type { Dispatcher } from './dispatcher.ts';
import type { HttpResponse, UploadedFile } from './types.ts';

// Tipos mínimos (os reais vêm de @types/express e @types/busboy depois do npm install).
interface Req { method: string; path: string; headers: Record<string, string | string[] | undefined>; query: Record<string, unknown>; body: unknown; ip?: string; pipe(d: unknown): unknown }
interface Res { status(c: number): Res; setHeader(k: string, v: string): void; append(k: string, v: string): void; end(b?: string): void; type(t: string): Res }
type Next = (err?: unknown) => void;
interface App { disable(k: string): void; set(k: string, v: unknown): void; use(...a: unknown[]): void; listen(port: number, cb: () => void): { close(cb: (e?: Error) => void): void } }
interface Express { (): App; json(o: { limit: string; type: string[] }): unknown }
interface BusboyInstance { on(ev: string, cb: (...a: any[]) => void): BusboyInstance }
type BusboyFactory = (o: { headers: Record<string, string | string[] | undefined>; limits: Record<string, number> }) => BusboyInstance;

const ID_RE = /^[A-Za-z0-9-]{8,64}$/;
const one = (v: string | string[] | undefined): string | undefined => (Array.isArray(v) ? v[0] : v);

function parseMultipart(req: Req, busboy: BusboyFactory, maxBytes: number): Promise<{ fields: Record<string, string>; file?: UploadedFile }> {
  return new Promise((resolve, reject) => {
    const fields: Record<string, string> = {}; let file: UploadedFile | undefined; let failed = false;
    const fail = (e: AppError) => { if (!failed) { failed = true; reject(e); } };
    const bb = busboy({ headers: req.headers, limits: { fileSize: maxBytes, files: 1, fields: 10, fieldSize: 2048, parts: 12 } });
    bb.on('field', (name: string, value: string) => { fields[name] = value; });
    bb.on('file', (fieldName: string, stream: NodeJS.ReadableStream & { resume(): void; truncated?: boolean }, info: { filename: string; mimeType: string }) => {
      const chunks: Buffer[] = [];
      stream.on('data', (c: Buffer) => chunks.push(c));
      stream.on('limit', () => fail(new AppError(413, 'file_too_large', `O ficheiro excede o limite de ${Math.floor(maxBytes / 1048576)} MiB.`)));
      stream.on('end', () => { if (!file) file = { fieldName, filename: info.filename, mimetype: info.mimeType, buffer: Buffer.concat(chunks) }; });
    });
    bb.on('filesLimit', () => fail(validationError('Envie apenas um ficheiro por pedido.')));
    bb.on('error', () => fail(validationError('Pedido multipart inválido.')));
    bb.on('close', () => { if (!failed) resolve(file ? { fields, file } : { fields }); });
    req.pipe(bb);
  });
}

function send(res: Res, r: HttpResponse): void {
  res.status(r.status);
  for (const [k, v] of Object.entries(r.headers ?? {})) res.setHeader(k, v);
  for (const c of r.setCookies ?? []) res.append('Set-Cookie', c);
  if (r.body === undefined) { res.end(); return; }
  res.type('application/json').end(JSON.stringify(r.body));
}

export async function createExpressApp(d: Dispatcher, o: { trustProxyHops: number; maxUploadBytes: number; production: boolean; logger: Logger }) {
  const express = ((await import('express')) as unknown as { default: Express }).default;
  const busboy = ((await import('busboy')) as unknown as { default: BusboyFactory }).default;
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', o.trustProxyHops);
  app.use(express.json({ limit: '256kb', type: ['application/json'] }));

  app.use(async (req: Req, res: Res, next: Next) => {
    const requestId = ID_RE.test(one(req.headers['x-request-id']) ?? '') ? one(req.headers['x-request-id'])! : randomUUID();
    try {
      let body: unknown = req.body; let file: UploadedFile | undefined;
      const m = d.match(req.method, req.path);
      if (m?.route.multipart && /^multipart\/form-data/i.test(one(req.headers['content-type']) ?? '')) {
        // Autenticação/CSRF ainda não correram: o limite de tamanho já protege a memória; o dispatcher valida a seguir.
        const parsed = await parseMultipart(req, busboy, o.maxUploadBytes);
        body = parsed.fields; file = parsed.file;
      }
      const headers: Record<string, string | undefined> = {};
      for (const [k, v] of Object.entries(req.headers)) headers[k.toLowerCase()] = one(v);
      const query: Record<string, string> = {};
      for (const [k, v] of Object.entries(req.query)) if (typeof v === 'string') query[k] = v;
      const base = { method: req.method, path: req.path, query, headers, body, ip: req.ip ?? 'unknown', requestId };
      send(res, await d.handle(file ? { ...base, file } : base));
    } catch (e) {
      const r = toErrorResponse(e, requestId);
      send(res, { status: r.status, headers: { ...securityHeaders(o.production), ...r.headers, 'X-Request-Id': requestId }, body: r.body });
      if (!(e instanceof AppError)) o.logger.error('erro no adaptador', { requestId, err: e });
    }
    void next;
  });

  // Erros do express.json (JSON malformado, corpo grande) chegam aqui, antes do nosso handler.
  app.use((err: { type?: string; status?: number }, _req: Req, res: Res, _next: Next) => {
    const requestId = randomUUID();
    const e = err.type === 'entity.too.large' ? new AppError(413, 'file_too_large', 'Corpo do pedido demasiado grande.')
      : err.type === 'entity.parse.failed' ? validationError('JSON inválido.') : err;
    const r = toErrorResponse(e, requestId);
    send(res, { status: r.status, headers: { ...securityHeaders(o.production), ...r.headers, 'X-Request-Id': requestId }, body: r.body });
  });

  return {
    listen: (port: number) => new Promise<{ close(): Promise<void> }>((resolve) => {
      const server = app.listen(port, () => resolve({ close: () => new Promise<void>((res2, rej) => server.close((e) => (e ? rej(e) : res2()))) }));
    }),
  };
}
