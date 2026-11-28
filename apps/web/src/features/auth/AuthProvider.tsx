'use client';
// Fornece o estado de sessão a toda a app. Efeitos e navegação ficam aqui; a lógica está em auth-state/auth-actions (testadas).
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer } from 'react';
import type { ReactNode } from 'react';
import type { ApiClient, MeDto, RegisterFields } from '@criativoao/shared';
import { authReducer, loadSession } from './auth-state';
import type { AuthState } from './auth-state';
import { performLogin, performLogout, performRegister } from './auth-actions';
import type { FormResult, LogoutResult } from './auth-actions';

export interface AuthContextValue {
  state: AuthState;
  refresh: () => Promise<void>;
  login: (f: { identifier: string; password: string }) => Promise<FormResult>;
  register: (f: RegisterFields) => Promise<FormResult>;
  logout: (all?: boolean) => Promise<LogoutResult>;
}
const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ api, children }: { api: Pick<ApiClient, 'auth'>; children: ReactNode }) {
  const [state, dispatch] = useReducer(authReducer, { status: 'loading' } as AuthState);

  useEffect(() => {
    let alive = true;
    loadSession(api).then((a) => { if (alive) dispatch(a); });
    return () => { alive = false; };
  }, [api]);

  const refresh = useCallback(async () => { dispatch({ type: 'retry' }); dispatch(await loadSession(api)); }, [api]);
  const loaded = (user: MeDto) => dispatch({ type: 'loaded', user });

  const value = useMemo<AuthContextValue>(() => ({
    state, refresh,
    login: async (f) => { const r = await performLogin(api, f); if (r.ok) loaded(r.user); return r; },
    register: async (f) => { const r = await performRegister(api, f); if (r.ok) loaded(r.user); return r; },
    logout: async (all = false) => { const r = await performLogout(api, all); if (r.ok) dispatch({ type: 'anonymous' }); return r; },
  }), [state, refresh, api]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const v = useContext(AuthContext);
  if (!v) throw new Error('useAuth deve ser usado dentro de <AuthProvider>.');
  return v;
}
