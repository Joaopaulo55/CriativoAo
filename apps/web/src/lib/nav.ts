import type { IconType } from 'react-icons';
import { LuHouse, LuLayoutDashboard, LuLogIn, LuUser } from 'react-icons/lu';
import { ROUTES } from '@criativoao/shared';
import type { AuthState } from '@/features/auth/auth-state';

export interface NavItem { href: string; label: string; icon: IconType }

/** Só existem itens para páginas que EXISTEM (nunca links mortos). Novas secções entram com as suas etapas. */
export function siteNavItems(auth: AuthState): NavItem[] {
  const items: NavItem[] = [{ href: ROUTES.home, label: 'Início', icon: LuHouse }];
  if (auth.status === 'authenticated') {
    items.push({ href: ROUTES.account, label: 'Conta', icon: LuUser });
    if (auth.user.capabilities.canUseCrao) items.push({ href: ROUTES.crao, label: 'Estúdio', icon: LuLayoutDashboard });
  } else if (auth.status === 'anonymous') {
    items.push({ href: ROUTES.login, label: 'Entrar', icon: LuLogIn });
  }
  return items;
}
export const craoNavItems = (): NavItem[] => [{ href: ROUTES.crao, label: 'Painel', icon: LuLayoutDashboard }];

/** "/" só está ativo em "/" exato; as outras rotas também no prefixo ("/crao/obras" ativa "/crao"). */
export function isActive(href: string, pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}
