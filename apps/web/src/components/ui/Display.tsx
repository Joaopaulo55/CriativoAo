import type { ElementType, ReactNode } from 'react';
import { cn, tw } from '@/lib/cn';

export function Card({ as: Tag = 'div', className, children }: { as?: ElementType; className?: string; children?: ReactNode }) {
  return <Tag className={cn('rounded-2xl border border-border bg-surface p-5 shadow-card sm:p-6', className)}>{children}</Tag>;
}

export type BadgeTone = 'neutral' | 'primary' | 'gold';
const BADGE: Record<BadgeTone, string> = {
  neutral: tw('bg-surface2 text-ink'), primary: tw('bg-primary-soft text-on-primary-soft'), gold: tw('bg-gold text-on-gold'),
};
export function Badge({ tone = 'neutral', children }: { tone?: BadgeTone; children?: ReactNode }) {
  return <span className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold', BADGE[tone])}>{children}</span>;
}

export function initialsOf(name: string): string {
  const parts = name.normalize('NFC').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = Array.from(parts[0]!)[0] ?? '?';
  const last = parts.length > 1 ? (Array.from(parts[parts.length - 1]!)[0] ?? '') : '';
  return (first + last).toLocaleUpperCase('pt-AO');
}

const AVATAR_SIZES = { sm: tw('h-8 w-8 text-xs'), md: tw('h-11 w-11 text-sm'), lg: tw('h-16 w-16 text-xl') } as const;
/** Avatar com iniciais (a foto de perfil entra quando houver edição de perfil). Decorativo: o nome vem sempre ao lado. */
export function Avatar({ name, size = 'md' }: { name: string; size?: keyof typeof AVATAR_SIZES }) {
  return <span aria-hidden="true" className={cn('inline-flex shrink-0 items-center justify-center rounded-full bg-primary-soft font-semibold text-on-primary-soft', AVATAR_SIZES[size])}>{initialsOf(name)}</span>;
}

export function PageHeader({ title, lead, children }: { title: string; lead?: string; children?: ReactNode }) {
  return (
    <header className="mb-6 sm:mb-8">
      <h1 className="text-3xl font-semibold leading-tight sm:text-4xl">{title}</h1>
      {lead ? <p className="mt-2 max-w-prose text-lg text-ink-muted">{lead}</p> : null}
      {children}
    </header>
  );
}
