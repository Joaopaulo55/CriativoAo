// Modelo de erros da API (códigos documentados em docs/05-contrato-api.md).
import type { ErrorCode } from '@criativoao/shared';
export type { ErrorCode };

export class AppError extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  readonly details: unknown;
  readonly headers: Record<string, string>;
  constructor(status: number, code: ErrorCode, message: string, details?: unknown, headers: Record<string, string> = {}) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.headers = headers;
  }
}

export const validationError = (message: string, details?: unknown) => new AppError(400, 'validation_error', message, details);
export const unauthenticated = (message = 'Autenticação necessária') => new AppError(401, 'unauthenticated', message);
export const forbidden = (message = 'Sem permissão para esta ação', details?: unknown) => new AppError(403, 'forbidden', message, details);
export const notFound = (message = 'Recurso não encontrado') => new AppError(404, 'not_found', message);
export const conflict = (message: string, details?: unknown) => new AppError(409, 'conflict', message, details);
export const unprocessable = (message: string, details?: unknown) => new AppError(422, 'unprocessable', message, details);
export const rateLimited = (retryAfterSeconds: number) =>
  new AppError(429, 'rate_limited', 'Demasiados pedidos. Tente novamente mais tarde.', { retryAfterSeconds }, { 'Retry-After': String(retryAfterSeconds) });
export const storageNotConfigured = () =>
  new AppError(503, 'storage_not_configured', 'O armazenamento de ficheiros (R2) não está configurado neste ambiente.');

export interface ErrorBody { error: { code: ErrorCode; message: string; details?: unknown; requestId: string } }

/** Converte qualquer erro em resposta segura: erros inesperados NUNCA expõem mensagem interna. */
export function toErrorResponse(err: unknown, requestId: string): { status: number; headers: Record<string, string>; body: ErrorBody } {
  if (err instanceof AppError) {
    const error: ErrorBody['error'] = { code: err.code, message: err.message, requestId };
    if (err.details !== undefined) error.details = err.details;
    return { status: err.status, headers: err.headers, body: { error } };
  }
  return { status: 500, headers: {}, body: { error: { code: 'internal_error', message: 'Erro interno do servidor.', requestId } } };
}
