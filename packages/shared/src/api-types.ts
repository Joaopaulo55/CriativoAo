// Tipos do contrato HTTP (docs/05-contrato-api.md) partilhados entre API e clientes.
export type ErrorCode =
  | 'validation_error' | 'unauthenticated' | 'forbidden' | 'chapter_locked' | 'not_found'
  | 'conflict' | 'revision_conflict' | 'file_too_large' | 'unsupported_media_type'
  | 'unprocessable' | 'rate_limited' | 'payments_not_configured' | 'email_not_configured'
  | 'storage_not_configured' | 'internal_error';
/** Erros que só existem no cliente (a API nunca os devolve). */
export type ClientErrorCode = 'network_error' | 'timeout' | 'invalid_response';

export interface MeDto {
  id: string; username: string; email: string | null; emailVerified: boolean; displayName: string; bio: string | null; roles: string[];
  capabilities: { canUseCrao: boolean; canModerate: boolean; isAdmin: boolean };
}
export interface RegisterRequest { email: string; username: string; displayName: string; password: string; accountType: 'reader' | 'author' }
export interface LoginRequest { identifier: string; password: string }
/** Web: sessão só em cookie (sem token no corpo). Nativo: `session` traz o token. */
export interface AuthResult { userId: string; session?: { token: string; expiresAt: string } }
export interface HealthReady { status: 'ready' | 'degraded'; database: 'up' | 'down'; storage: 'configured' | 'not_configured'; email: 'configured' | 'not_configured'; payments: 'enabled' | 'disabled' }
