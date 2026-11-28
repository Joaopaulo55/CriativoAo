// Ações de autenticação (login, registo, logout): validação no cliente + chamada à API + tradução de erros para português.
import { ApiError, fieldErrorsOf, normalizeRegister, validateLogin, validateRegister } from '@criativoao/shared';
import type { ApiClient, FieldErrors, MeDto, RegisterFields } from '@criativoao/shared';
import { NETWORK_DOWN, SERVICE_DOWN } from './auth-state';

export type FormResult = { ok: true; user: MeDto } | { ok: false; fieldErrors: FieldErrors; formError?: string };
export const COOKIES_BLOCKED = 'A sessão não ficou ativa neste navegador. Verifique se os cookies estão permitidos e tente entrar novamente.';

export function describeApiError(err: unknown, context: 'login' | 'register' | 'session'): string {
  if (!(err instanceof ApiError)) return NETWORK_DOWN;
  if (err.isNetwork) return err.message;
  const ref = err.requestId ? ` (ref. ${err.requestId})` : '';
  switch (err.status) {
    case 400: return 'Verifique os campos assinalados.';
    case 401: return context === 'login' ? 'Email, nome de utilizador ou password incorretos.' : 'A sua sessão terminou. Inicie sessão novamente.';
    case 403: return 'Esta conta está suspensa ou desativada. Contacte o suporte.';
    case 409: return err.message;
    case 429: {
      const secs = (err.details as { retryAfterSeconds?: number } | undefined)?.retryAfterSeconds ?? 60;
      const mins = Math.max(1, Math.ceil(secs / 60));
      return `Demasiadas tentativas. Tente novamente dentro de ${mins} ${mins === 1 ? 'minuto' : 'minutos'}.`;
    }
    default: return `${SERVICE_DOWN}${ref}`;
  }
}

async function finish(api: Pick<ApiClient, 'auth'>): Promise<FormResult> {
  try {
    return { ok: true, user: await api.auth.me() };
  } catch {
    // A conta/sessão foram aceites mas o cookie não voltou (cookies bloqueados ou domínios diferentes sem proxy).
    return { ok: false, fieldErrors: {}, formError: COOKIES_BLOCKED };
  }
}

export async function performLogin(api: Pick<ApiClient, 'auth'>, f: { identifier: string; password: string }): Promise<FormResult> {
  const fieldErrors = validateLogin(f);
  if (Object.keys(fieldErrors).length) return { ok: false, fieldErrors };
  try { await api.auth.login({ identifier: f.identifier.trim(), password: f.password }); }
  catch (e) { return { ok: false, fieldErrors: fieldErrorsOf(e), formError: describeApiError(e, 'login') }; }
  return finish(api);
}

export async function performRegister(api: Pick<ApiClient, 'auth'>, f: RegisterFields): Promise<FormResult> {
  const fieldErrors = validateRegister(f);
  if (Object.keys(fieldErrors).length) return { ok: false, fieldErrors };
  const n = normalizeRegister(f);
  if (n.accountType === '') return { ok: false, fieldErrors: { accountType: 'Escolha se quer ler ou escrever.' } };
  try { await api.auth.register({ email: n.email, username: n.username, displayName: n.displayName, password: n.password, accountType: n.accountType }); }
  catch (e) {
    const fe = fieldErrorsOf(e);
    // Erros por campo (ex.: email já registado) aparecem junto ao campo; os restantes (rede, limite, serviço) num aviso geral.
    return Object.keys(fe).length > 0 ? { ok: false, fieldErrors: fe } : { ok: false, fieldErrors: fe, formError: describeApiError(e, 'register') };
  }
  return finish(api);
}

export type LogoutResult = { ok: true } | { ok: false; message: string };
/** 401 no logout = a sessão já não existia: é sucesso. Falhas de rede NÃO são sucesso (o utilizador continuaria autenticado). */
export async function performLogout(api: Pick<ApiClient, 'auth'>, all = false): Promise<LogoutResult> {
  try { await (all ? api.auth.logoutAll() : api.auth.logout()); return { ok: true }; }
  catch (e) {
    if (e instanceof ApiError && e.status === 401) return { ok: true };
    return { ok: false, message: describeApiError(e, 'session') };
  }
}
