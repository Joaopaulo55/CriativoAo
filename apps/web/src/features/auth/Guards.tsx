'use client';
import type { ReactNode } from 'react';
import { LuLock, LuPenLine } from 'react-icons/lu';
import { ROUTES } from '@criativoao/shared';
import { Alert, EmptyState, Skeleton } from '@/components/ui/Feedback';
import { Button, LinkButton } from '@/components/ui/Button';
import { useAuth } from './AuthProvider';
import type { AuthState } from './auth-state';

export function loginHref(currentPath: string): string { return `${ROUTES.login}?next=${encodeURIComponent(currentPath)}`; }

/** Parte visual dos guardas (pura, testável): o que mostrar para cada estado de sessão. */
export function AuthGateView({ state, path, onRetry, children }: { state: AuthState; path: string; onRetry: () => void; children: ReactNode }) {
  if (state.status === 'loading') return <div aria-busy="true" className="space-y-4" role="status"><h1 className="sr-only">A verificar a sessão</h1><Skeleton className="h-10 w-2/3" /><Skeleton className="h-40 w-full" /></div>;
  if (state.status === 'error') return <div className="space-y-4"><h1 className="sr-only">Erro ao verificar a sessão</h1><Alert tone="error" title="Não foi possível verificar a sessão">{state.message}</Alert><Button variant="secondary" onClick={onRetry}>Tentar novamente</Button></div>;
  if (state.status === 'anonymous') {
    return (
      <EmptyState level={1} icon={LuLock} title="Inicie sessão para continuar" action={<div className="flex flex-wrap justify-center gap-3"><LinkButton href={loginHref(path)}>Entrar</LinkButton><LinkButton href={ROUTES.register} variant="secondary">Criar conta</LinkButton></div>}>
        Esta página só está disponível para utilizadores com sessão iniciada.
      </EmptyState>
    );
  }
  return <>{children}</>;
}

export function RequireAuth({ path, children }: { path: string; children: ReactNode }) {
  const { state, refresh } = useAuth();
  return <AuthGateView state={state} path={path} onRetry={() => { void refresh(); }}>{children}</AuthGateView>;
}

export function AuthorGateView({ state, children }: { state: AuthState; children: ReactNode }) {
  if (state.status === 'authenticated' && !state.user.capabilities.canUseCrao) {
    return (
      <EmptyState level={1} icon={LuPenLine} title="Esta área é para escritores" action={<LinkButton href={ROUTES.home} variant="secondary">Voltar ao CriativoAO</LinkButton>}>
        A sua conta é de leitor. O estúdio CRAO só está disponível para contas de escritor.
      </EmptyState>
    );
  }
  return <>{children}</>;
}
