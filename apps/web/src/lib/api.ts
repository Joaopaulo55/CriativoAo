import { createApiClient } from '@criativoao/shared';
import type { ApiClient } from '@criativoao/shared';

/** URL da API: absoluto (dev: http://localhost:4000) ou "/api" quando se usa o proxy por rewrite (produção). */
export function resolveApiBaseUrl(env: string | undefined): string {
  const v = (env ?? '').trim();
  return v === '' ? 'http://localhost:4000' : v;
}

let singleton: ApiClient | undefined;
export function getApi(): ApiClient {
  singleton ??= createApiClient({ baseUrl: resolveApiBaseUrl(process.env['NEXT_PUBLIC_API_BASE_URL']), client: 'web' });
  return singleton;
}
