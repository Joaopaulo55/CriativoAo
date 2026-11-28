'use client';
// Abstração de links: os componentes usam <AppLink>; a app injeta next/link (Providers) e os testes/pré-visualizações usam <a>.
import { createContext, useContext } from 'react';
import type { ComponentType, MouseEventHandler, ReactNode } from 'react';

export interface LinkProps {
  href: string; className?: string | undefined; children?: ReactNode; 'aria-current'?: 'page' | undefined; 'aria-label'?: string | undefined; onClick?: MouseEventHandler<HTMLAnchorElement> | undefined;
}
export type LinkComponent = ComponentType<LinkProps>;

const DefaultLink: LinkComponent = ({ href, children, ...rest }) => <a href={href} {...rest}>{children}</a>;
const LinkContext = createContext<LinkComponent>(DefaultLink);

export function LinkProvider({ component, children }: { component: LinkComponent; children: ReactNode }) {
  return <LinkContext.Provider value={component}>{children}</LinkContext.Provider>;
}
export function AppLink(props: LinkProps) {
  const C = useContext(LinkContext);
  return <C {...props} />;
}
