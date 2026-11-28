// Estado de sessão no browser: puro e testável (sem React).
import { ApiError } from '@criativoao/shared';
import type { ApiClient, MeDto } from '@criativoao/shared';

export type AuthState =
  | { status: 'loading' }
  | { status: 'anonymous' }
  | { status: 'authenticated'; user: MeDto }
  | { status: 'error'; message: string };
export type AuthAction = { type: 'loaded'; user: MeDto } | { type: 'anonymous' } | { type: 'failed'; message: string } | { type: 'retry' };

export function authReducer(state: AuthState, a: AuthAction): AuthState {
  switch (a.type) {
    case 'loaded': return { status: 'authenticated', user: a.user };
    case 'anonymous': return { status: 'anonymous' };
    case 'failed': return { status: 'error', message: a.message };
    case 'retry': return { status: 'loading' };
    default: return state;
  }
}

export const NETWORK_DOWN = 'Não foi possível contactar o servidor. Verifique a ligação à internet e tente novamente.';
export const SERVICE_DOWN = 'O serviço não está disponível neste momento. Tente novamente dentro de instantes.';

/** Pergunta à API quem é o utilizador. 401 = anónimo (normal); qualquer outra falha = erro recuperável (nunca finge "sem sessão"). */
export async function loadSession(api: Pick<ApiClient, 'auth'>): Promise<AuthAction> {
  try {
    return { type: 'loaded', user: await api.auth.me() };
  } catch (e) {
    if (e instanceof ApiError) {
      if (e.status === 401) return { type: 'anonymous' };
      return { type: 'failed', message: e.isNetwork ? e.message : SERVICE_DOWN };
    }
    return { type: 'failed', message: NETWORK_DOWN };
  }
}
