import { cn } from '@/lib/cn';
import { logoShapes } from '@criativoao/shared/design';
import { AppLink } from './Link';

export type LogoApp = 'criativoao' | 'crao';

/** Marca (geometria em packages/shared/src/design/logo.ts: a mesma que gera os ícones da PWA). Decorativa. */
export function LogoMark({ app, className }: { app: LogoApp; className?: string }) {
  const camel = (k: string) => k.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
  return (
    <svg viewBox="0 0 64 64" className={cn('h-9 w-9 shrink-0', className)} aria-hidden="true" focusable="false">
      {logoShapes(app).map((s, i) => {
        const Tag = s.tag;
        return <Tag key={i} {...Object.fromEntries(Object.entries(s.attrs).map(([k, v]) => [camel(k), v]))} />;
      })}
    </svg>
  );
}

/** `onNav`: o nome usa as cores da barra de navegação (fundo escuro no CRAO) em vez das do conteúdo. */
export function Logo({ app, href, className, onNav }: { app: LogoApp; href?: string; className?: string; onNav?: boolean }) {
  const inner = (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark app={app} />
      <span className={cn('font-display text-xl font-semibold tracking-tight', onNav ? 'text-nav-ink' : 'text-ink')}>{app === 'criativoao' ? <>Criativo<span className="text-primary">AO</span></> : <>CRAO<span className={cn('ml-1.5 hidden text-sm font-medium sm:inline', onNav ? 'text-nav-ink-muted' : 'text-ink-muted')}>estúdio</span></>}</span>
    </span>
  );
  return href ? <AppLink href={href} aria-label={app === 'criativoao' ? 'CriativoAO, página inicial' : 'CRAO, painel do estúdio'} className="rounded-lg no-underline">{inner}</AppLink> : inner;
}
