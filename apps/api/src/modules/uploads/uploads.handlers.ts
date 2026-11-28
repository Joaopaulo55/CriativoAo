import { validationError } from '../../lib/errors.ts';
import type { Route } from '../../http/types.ts';
import type { UploadsService } from './uploads.service.ts';

export function uploadsRoutes(d: { uploads: UploadsService }): Route[] {
  return [{
    method: 'POST', path: '/v1/uploads/images', auth: 'user', multipart: true,
    async handler(req, ctx) {
      if (!req.file) throw validationError('Envie um ficheiro no campo "file" (multipart/form-data).', { file: 'Obrigatório.' });
      const fields = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      return { status: 201, body: { data: await d.uploads.uploadImage(ctx.principal!, fields, req.file) } };
    },
  }];
}
