import type { ReactNode } from 'react';
import { LuArrowLeft, LuLogOut } from 'react-icons/lu';
import { ROUTES } from '@criativoao/shared';
import type { MeDto } from '@criativoao/shared';
import { craoNavItems, isActive } from '@/lib/nav';
import { cn } from '@/lib/cn';
import { Logo } from '@/components/ui/Logo';
import { Icon } from '@/components/ui/Icon';
import { Avatar } from '@/components/ui/Display';
import { AppLink } from '@/components/ui/Link';
import { BottomNav, SkipLink } from './Nav';

/** Moldura do CRAO (estúdio): barra lateral verde em ecrãs grandes, barra superior + inferior em telemóvel. */
export function CraoShellView({ user, pathname, themeToggle, onLogout, children }: { user: MeDto | null; pathname: string | null; themeToggle: ReactNode; onLogout: () => void; children: ReactNode }) {
  const items = craoNavItems();
  return (
    <div data-app="crao" className="min-h-dvh bg-bg text-ink lg:grid lg:grid-cols-[16rem_1fr]">
      <SkipLink />
      <aside className="hidden flex-col bg-nav-bg p-4 text-nav-ink lg:flex">
        <div className="px-2 py-3"><Logo app="crao" href={ROUTES.crao} onNav /></div>
        <nav aria-label="Estúdio" className="mt-6 flex-1">
          <ul className="space-y-1">
            {items.map((i) => { const active = isActive(i.href, pathname); return (
              <li key={i.href}><AppLink href={i.href} aria-current={active ? 'page' : undefined} className={cn('flex min-h-[2.75rem] items-center gap-3 rounded-xl px-3 font-medium text-nav-ink no-underline hover:bg-nav-active-bg', active && 'bg-nav-active-bg')}><Icon as={i.icon} />{i.label}</AppLink></li>
            ); })}
          </ul>
        </nav>
        <div className="space-y-1 border-t border-nav-active-bg pt-4">
          <AppLink href={ROUTES.home} className="flex min-h-[2.75rem] items-center gap-3 rounded-xl px-3 font-medium text-nav-ink no-underline hover:bg-nav-active-bg"><Icon as={LuArrowLeft} />Ir para o CriativoAO</AppLink>
          {user ? <div className="flex items-center gap-3 px-3 py-2"><Avatar name={user.displayName} size="sm" /><span className="min-w-0 truncate text-sm text-nav-ink-muted">{user.displayName}</span></div> : null}
          <button type="button" onClick={onLogout} className="flex min-h-[2.75rem] w-full items-center gap-3 rounded-xl px-3 text-left font-medium text-nav-ink hover:bg-nav-active-bg"><Icon as={LuLogOut} />Sair</button>
        </div>
      </aside>
      <div className="flex min-w-0 flex-col">
        <header className="flex h-16 items-center justify-between border-b border-border bg-surface px-4 sm:px-6 lg:justify-end">
          <div className="lg:hidden"><Logo app="crao" href={ROUTES.crao} /></div>
          <div className="flex items-center gap-1">{themeToggle}</div>
        </header>
        <main id="conteudo" tabIndex={-1} className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 pb-28 sm:px-6 lg:pb-12">{children}</main>
      </div>
      <div className="lg:hidden"><BottomNav items={[...items, { href: ROUTES.home, label: 'CriativoAO', icon: LuArrowLeft }]} pathname={pathname} label="Estúdio (telemóvel)" /></div>
    </div>
  );
}
