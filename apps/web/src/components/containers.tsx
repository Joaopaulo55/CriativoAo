'use client';
// Contentores: ligam hooks do Next (router, pathname, search params) e o estado de sessão às vistas puras.
import { useState } from 'react';
import type { ReactNode } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ROUTES, safeNextPath } from '@criativoao/shared';
import type { AccountType } from '@criativoao/shared';
import { useAuth } from '@/features/auth/AuthProvider';
import { AuthGateView, AuthorGateView, RequireAuth } from '@/features/auth/Guards';
import { LoginForm, RegisterForm } from '@/features/auth/forms';
import { Alert } from '@/components/ui/Feedback';
import { LinkButton } from '@/components/ui/Button';
import { SiteChromeView } from '@/components/shell/SiteChrome';
import { CraoShellView } from '@/components/shell/CraoShell';
import { ThemeToggle } from '@/components/shell/ThemeToggle';
import { HomeView } from '@/components/views/HomeView';
import { AccountView } from '@/components/views/AccountView';
import { CraoDashboardView } from '@/components/views/CraoDashboardView';

export function SiteFrame({ children }: { children: ReactNode }) {
  const { state, logout } = useAuth();
  const pathname = usePathname(); const router = useRouter();
  const [error, setError] = useState<string | undefined>();
  const onLogout = async () => { const r = await logout(); if (r.ok) { setError(undefined); router.replace(ROUTES.home); } else setError(r.message); };
  return (
    <SiteChromeView auth={state} pathname={pathname} themeToggle={<ThemeToggle />} onLogout={onLogout}
      notice={error ? <Alert tone="error" title="Não foi possível terminar a sessão">{error}</Alert> : null}>
      {children}
    </SiteChromeView>
  );
}

export function HomeContainer() { return <HomeView auth={useAuth().state} />; }

export function AccountContainer() {
  const { state, logout } = useAuth(); const router = useRouter();
  const [busy, setBusy] = useState(false); const [error, setError] = useState<string | undefined>();
  const run = async (all: boolean) => {
    setBusy(true); setError(undefined);
    const r = await logout(all);
    if (r.ok) router.replace(ROUTES.home); else { setError(r.message); setBusy(false); }
  };
  return (
    <RequireAuth path={ROUTES.account}>
      {state.status === 'authenticated' ? <AccountView user={state.user} busy={busy} error={error} onLogout={() => { void run(false); }} onLogoutAll={() => { void run(true); }} /> : null}
    </RequireAuth>
  );
}

export function LoginContainer() {
  const { state, login } = useAuth(); const router = useRouter();
  const next = safeNextPath(useSearchParams().get('next'));
  if (state.status === 'authenticated') {
    return <Alert tone="info" title="Já tem sessão iniciada"><p className="mb-3">Entrou como {state.user.displayName}.</p><LinkButton href={next}>Continuar</LinkButton></Alert>;
  }
  return <LoginForm login={login} onSuccess={() => router.replace(next)} />;
}

export function RegisterContainer() {
  const { state, register } = useAuth(); const router = useRouter();
  const params = useSearchParams(); const next = safeNextPath(params.get('next'));
  const tipo = params.get('tipo');
  const initial: AccountType | '' = tipo === 'escritor' ? 'author' : tipo === 'leitor' ? 'reader' : '';
  if (state.status === 'authenticated') {
    return <Alert tone="info" title="Já tem sessão iniciada"><p className="mb-3">Entrou como {state.user.displayName}.</p><LinkButton href={ROUTES.home}>Ir para o início</LinkButton></Alert>;
  }
  // Escritores seguem para o CRAO (onde começam); leitores para o destino pedido ou para o início.
  return <RegisterForm initialType={initial} register={register} onSuccess={(user, type) => router.replace(type === 'author' && user.capabilities.canUseCrao ? ROUTES.crao : next)} />;
}

export function CraoFrame({ children }: { children: ReactNode }) {
  const { state, logout, refresh } = useAuth();
  const pathname = usePathname(); const router = useRouter();
  const onLogout = async () => { const r = await logout(); if (r.ok) router.replace(ROUTES.home); };
  if (state.status === 'authenticated' && state.user.capabilities.canUseCrao) {
    return <CraoShellView user={state.user} pathname={pathname} themeToggle={<ThemeToggle />} onLogout={onLogout}>{children}</CraoShellView>;
  }
  // Sem sessão, com erro ou conta de leitor: mostra o motivo dentro da moldura do CriativoAO.
  return (
    <SiteChromeView auth={state} pathname={pathname} themeToggle={<ThemeToggle />} onLogout={onLogout}>
      <AuthGateView state={state} path={ROUTES.crao} onRetry={() => { void refresh(); }}>
        <AuthorGateView state={state}>{null}</AuthorGateView>
      </AuthGateView>
    </SiteChromeView>
  );
}

export function CraoHome() {
  const { state } = useAuth();
  return state.status === 'authenticated' ? <CraoDashboardView user={state.user} /> : null;
}
