import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn, tw } from '@/lib/cn';
import { AppLink } from './Link';
import { Spinner } from './Feedback';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
const BASE = tw('inline-flex min-h-[2.75rem] items-center justify-center gap-2 rounded-xl px-5 text-base font-semibold no-underline transition-colors disabled:cursor-not-allowed disabled:opacity-60');
export const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: tw('bg-primary text-on-primary hover:bg-primary-hover'),
  secondary: tw('border border-border-strong bg-surface text-ink hover:bg-surface2'),
  ghost: tw('bg-transparent text-ink hover:bg-surface2'),
  danger: tw('bg-danger text-bg hover:opacity-90'),
};
export const buttonClass = (variant: ButtonVariant = 'primary', fullWidth = false, extra?: string): string => cn(BASE, BUTTON_VARIANTS[variant], fullWidth && 'w-full', extra);

type NativeButton = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type' | 'className'>;
export interface ButtonProps extends NativeButton {
  type?: 'button' | 'submit' | 'reset'; variant?: ButtonVariant; fullWidth?: boolean; loading?: boolean; loadingLabel?: string; className?: string; children?: ReactNode;
}

/** `type` é "button" por omissão (nunca submete um formulário sem querer). Em carregamento fica desativado: sem duplo envio. */
export function Button({ type = 'button', variant = 'primary', fullWidth, loading, loadingLabel = 'A processar', className, children, disabled, ...rest }: ButtonProps) {
  return (
    <button type={type} disabled={disabled || loading} aria-busy={loading || undefined} className={buttonClass(variant, fullWidth, className)} {...rest}>
      {loading ? <Spinner label={loadingLabel} /> : null}
      {children}
    </button>
  );
}

export function LinkButton({ href, variant = 'primary', fullWidth, className, children }: { href: string; variant?: ButtonVariant; fullWidth?: boolean; className?: string; children?: ReactNode }) {
  return <AppLink href={href} className={buttonClass(variant, fullWidth, className)}>{children}</AppLink>;
}
