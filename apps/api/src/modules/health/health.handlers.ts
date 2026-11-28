// Liveness e readiness. Nunca devolvem texto de erros internos nem valores de configuração.
import type { Db } from '../../lib/db.ts';
import type { Route } from '../../http/types.ts';

export function healthRoutes(d: { db: Db; features: { storage: boolean; email: boolean; payments: boolean } }): Route[] {
  return [
    { method: 'GET', path: '/v1/health', auth: 'public', async handler() { return { status: 200, body: { data: { status: 'ok' } } }; } },
    { method: 'GET', path: '/v1/health/ready', auth: 'public', async handler() {
      let database: 'up' | 'down' = 'up';
      try { await d.db.query('SELECT 1'); } catch { database = 'down'; }
      const features = { storage: d.features.storage ? 'configured' : 'not_configured', email: d.features.email ? 'configured' : 'not_configured', payments: d.features.payments ? 'enabled' : 'disabled' };
      return { status: database === 'up' ? 200 : 503, body: { data: { status: database === 'up' ? 'ready' : 'degraded', database, ...features } } };
    } },
  ];
}
