import type { ReactNode } from 'react';
import { LuLogOut } from 'react-icons/lu';
import { ROUTES } from '@criativoao/shared';
import { siteNavItems } from '@/lib/nav';
import type { AuthState } from '@/features/auth/auth-state';
import { Logo } from '@/components/ui/Logo';
import { Icon } from '@/components/ui/Icon';
import { LinkButton } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Feedback';
import { BottomNav, HeaderNav, SkipLink } from './Nav';

/** Moldura do CriativoAO (leitura). Apresentação pura: recebe sessão, rota ativa e ações; o contentor ligado ao Next está em SiteFrame. */
export function SiteChromeView({ auth, pathname, themeToggle, onLogout, notice, children }: { auth: AuthState; pathname: string | null; themeToggle: ReactNode; onLogout: () => void; notice?: ReactNode; children: ReactNode }) {
  const items = siteNavItems(auth);
  return (
    <div data-app="criativoao" className="flex min-h-dvh flex-col bg-bg text-ink">
      <SkipLink />
      <header className="sticky top-0 z-20 border-b border-border bg-bg/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Logo app="criativoao" href={ROUTES.home} />
          <div className="flex items-center gap-1">
            <HeaderNav items={items} pathname={pathname} />
            {auth.status === 'authenticated' ? (
              <button type="button" onClick={onLogout} className="hidden min-h-[2.75rem] items-center gap-2 rounded-xl px-3 font-medium text-ink hover:bg-surface2 md:inline-flex"><Icon as={LuLogOut} size="sm" />Sair</button>
            ) : auth.status === 'anonymous' ? (
              <span className="ml-1 hidden md:inline-flex"><LinkButton href={ROUTES.register}>Criar conta</LinkButton></span>
            ) : auth.status === 'loading' ? <Skeleton className="hidden h-10 w-28 md:block" /> : null}
            {themeToggle}
          </div>
        </div>
      </header>
      <main id="conteudo" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 pb-28 sm:px-6 md:pb-12">{notice ? <div className="mb-6">{notice}</div> : null}{children}</main>
      <footer className="border-t border-border bg-surface2 px-4 py-6 pb-28 text-sm text-ink-muted sm:px-6 md:pb-6">
        <div className="mx-auto max-w-6xl">CriativoAO: histórias para ler, escrever e partilhar.</div>
      </footer>
      <BottomNav items={items} pathname={pathname} />
    </div>
  );
}
