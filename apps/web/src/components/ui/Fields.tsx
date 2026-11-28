'use client';
import { useState } from 'react';
import type { InputHTMLAttributes, ReactNode } from 'react';
import { LuBookOpen, LuCircleAlert, LuEye, LuEyeOff, LuPenLine } from 'react-icons/lu';
import type { IconType } from 'react-icons';
import { cn, tw } from '@/lib/cn';
import { Icon } from './Icon';

const INPUT = tw('block min-h-[2.75rem] w-full rounded-xl border bg-surface px-4 py-2.5 text-base text-ink placeholder:text-ink-muted disabled:opacity-60');

interface FieldBase { id: string; label: string; error?: string | undefined; hint?: string | undefined; required?: boolean | undefined; className?: string | undefined }
export type TextFieldProps = FieldBase & Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'className' | 'required'>;

function describedBy(id: string, hint?: string, error?: string): string | undefined {
  const ids = [hint ? `${id}-hint` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ');
  return ids || undefined;
}

function FieldShell({ id, label, error, hint, required, className, children }: FieldBase & { children: ReactNode }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {label}
        {required ? <span aria-hidden="true" className="text-danger"> *</span> : null}
      </label>
      {hint ? <p id={`${id}-hint`} className="text-sm text-ink-muted">{hint}</p> : null}
      {children}
      {error ? <p id={`${id}-error`} className="flex items-start gap-1.5 text-sm text-danger"><Icon as={LuCircleAlert} size="sm" className="mt-0.5" /><span>{error}</span></p> : null}
    </div>
  );
}

/** Campo de texto acessível: <label> ligado, dica e erro ligados por aria-describedby, aria-invalid, 16px (sem zoom no iOS). */
export function TextField({ id, label, error, hint, required, className, ...input }: TextFieldProps) {
  return (
    <FieldShell id={id} label={label} error={error} hint={hint} required={required} className={className}>
      <input id={id} aria-invalid={error ? true : undefined} aria-describedby={describedBy(id, hint, error)} aria-required={required || undefined} className={cn(INPUT, error ? 'border-danger' : 'border-border-strong')} {...input} />
    </FieldShell>
  );
}

export function PasswordField({ id, label, error, hint, required, className, ...input }: TextFieldProps) {
  const [shown, setShown] = useState(false);
  return (
    <FieldShell id={id} label={label} error={error} hint={hint} required={required} className={className}>
      <div className="relative">
        <input id={id} {...input} type={shown ? 'text' : 'password'} spellCheck={false} autoCapitalize="none" aria-invalid={error ? true : undefined} aria-describedby={describedBy(id, hint, error)} aria-required={required || undefined} className={cn(INPUT, 'pr-12', error ? 'border-danger' : 'border-border-strong')} />
        <button type="button" onClick={() => setShown((v) => !v)} aria-pressed={shown} aria-label={shown ? 'Ocultar password' : 'Mostrar password'} className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-xl text-ink-muted hover:text-ink">
          <Icon as={shown ? LuEyeOff : LuEye} />
        </button>
      </div>
    </FieldShell>
  );
}

export interface ChoiceOption<V extends string> { value: V; title: string; description: string; icon: IconType }
export const ACCOUNT_TYPE_OPTIONS: ChoiceOption<'reader' | 'author'>[] = [
  { value: 'reader', title: 'Quero ler', description: 'Descobrir histórias, guardar favoritos e seguir escritores.', icon: LuBookOpen },
  { value: 'author', title: 'Quero escrever', description: 'Publicar as minhas obras no CRAO. Inclui tudo o que o leitor tem.', icon: LuPenLine },
];

/** Escolha de tipo de conta: rádios nativos (teclado e leitores de ecrã) estilizados como cartões. */
export function AccountTypePicker({ name = 'accountType', value, onChange, error }: { name?: string; value: 'reader' | 'author' | ''; onChange: (v: 'reader' | 'author') => void; error?: string | undefined }) {
  return (
    <fieldset aria-describedby={error ? `${name}-error` : undefined} className="space-y-2">
      <legend className="mb-1.5 block text-sm font-medium text-ink">Como quer usar o CriativoAO?<span aria-hidden="true" className="text-danger"> *</span></legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {ACCOUNT_TYPE_OPTIONS.map((o) => (
          <div key={o.value}>
            <input type="radio" id={`${name}-${o.value}`} name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="peer sr-only" />
            <label htmlFor={`${name}-${o.value}`} className="flex h-full cursor-pointer gap-3 rounded-xl border-2 border-border-strong bg-surface p-4 hover:bg-surface2 peer-checked:border-primary peer-checked:bg-primary-soft peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring">
              <Icon as={o.icon} size="lg" className="mt-0.5 text-primary" />
              <span><span className="block font-semibold text-ink">{o.title}</span><span className="mt-0.5 block text-sm text-ink-muted">{o.description}</span></span>
            </label>
          </div>
        ))}
      </div>
      {error ? <p id={`${name}-error`} className="flex items-start gap-1.5 text-sm text-danger"><Icon as={LuCircleAlert} size="sm" className="mt-0.5" /><span>{error}</span></p> : null}
    </fieldset>
  );
}
