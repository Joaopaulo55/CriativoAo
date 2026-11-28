import { cn, tw } from '@/lib/cn';
import { isActive } from '@/lib/nav';
import type { NavItem } from '@/lib/nav';
import { AppLink } from '@/components/ui/Link';
import { Icon } from '@/components/ui/Icon';

export function SkipLink() {
  return <a href="#conteudo" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-on-primary focus:no-underline">Saltar para o conteúdo</a>;
}

const LINK = tw('inline-flex min-h-[2.75rem] items-center gap-2 rounded-xl px-3 font-medium no-underline hover:bg-surface2');
/** Navegação do cabeçalho (ecrãs médios e grandes). */
export function HeaderNav({ items, pathname, label = 'Principal' }: { items: NavItem[]; pathname: string | null; label?: string }) {
  return (
    <nav aria-label={label} className="hidden md:block">
      <ul className="flex items-center gap-1">
        {items.map((i) => { const active = isActive(i.href, pathname); return (
          <li key={i.href}><AppLink href={i.href} aria-current={active ? 'page' : undefined} className={cn(LINK, active ? 'bg-primary-soft text-on-primary-soft' : 'text-ink')}><Icon as={i.icon} size="sm" />{i.label}</AppLink></li>
        ); })}
      </ul>
    </nav>
  );
}

/** Barra inferior para telemóvel (polegar). Respeita a área segura (iPhone). */
export function BottomNav({ items, pathname, label = 'Principal (telemóvel)' }: { items: NavItem[]; pathname: string | null; label?: string }) {
  return (
    <nav aria-label={label} className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-nav-bg pb-[env(safe-area-inset-bottom)] md:hidden">
      <ul className="grid" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((i) => { const active = isActive(i.href, pathname); return (
          <li key={i.href}>
            <AppLink href={i.href} aria-current={active ? 'page' : undefined} className={cn('flex min-h-[3.5rem] flex-col items-center justify-center gap-0.5 text-xs font-medium no-underline', active ? 'text-nav-ink' : 'text-nav-ink-muted')}>
              <span className={cn('inline-flex h-7 w-14 items-center justify-center rounded-full', active && 'bg-nav-active-bg')}><Icon as={i.icon} /></span>{i.label}
            </AppLink>
          </li>
        ); })}
      </ul>
    </nav>
  );
}
