import type { ReactNode, Ref } from 'react';
import { LuCircleAlert, LuCircleCheck, LuInfo, LuTriangleAlert } from 'react-icons/lu';
import type { IconType } from 'react-icons';
import { cn, tw } from '@/lib/cn';
import { Icon } from './Icon';

export function Spinner({ label = 'A carregar', className }: { label?: string; className?: string }) {
  return (
    <span role="status" className="inline-flex items-center">
      <svg className={cn('h-5 w-5 animate-spin motion-reduce:animate-none', className)} viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
        <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" opacity="0.25" />
        <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      </svg>
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn('animate-pulse rounded-lg bg-surface2 motion-reduce:animate-none', className)} />;
}

export type AlertTone = 'error' | 'info' | 'success' | 'warning';
const TONES: Record<AlertTone, { box: string; icon: IconType; role: 'alert' | 'status' }> = {
  error: { box: tw('bg-danger-soft text-on-danger-soft'), icon: LuCircleAlert, role: 'alert' },
  info: { box: tw('bg-primary-soft text-on-primary-soft'), icon: LuInfo, role: 'status' },
  success: { box: tw('bg-success-soft text-on-success-soft'), icon: LuCircleCheck, role: 'status' },
  warning: { box: tw('bg-warning-soft text-on-warning-soft'), icon: LuTriangleAlert, role: 'status' },
};

export function Alert({ tone = 'info', title, children, className, alertRef }: { tone?: AlertTone; title?: string; children?: ReactNode; className?: string; alertRef?: Ref<HTMLDivElement> }) {
  const t = TONES[tone];
  return (
    <div ref={alertRef} role={t.role} tabIndex={-1} className={cn('flex gap-3 rounded-xl p-4 text-sm leading-relaxed', t.box, className)}>
      <Icon as={t.icon} className="mt-0.5" />
      <div className="min-w-0 flex-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className={title ? 'mt-1' : ''}>{children}</div> : null}
      </div>
    </div>
  );
}

export function EmptyState({ icon, title, children, action, level = 2 }: { icon: IconType; title: string; children?: ReactNode; action?: ReactNode; level?: 1 | 2 }) {
  const Heading = level === 1 ? 'h1' : 'h2';
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-border-strong bg-surface px-6 py-12 text-center">
      <span className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-on-primary-soft"><Icon as={icon} size="lg" /></span>
      <Heading className="text-xl font-semibold">{title}</Heading>
      {children ? <div className="mt-2 max-w-prose text-ink-muted">{children}</div> : null}
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}
