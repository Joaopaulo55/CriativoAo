'use client';
import { useRef, useState } from 'react';
import type { ChangeEvent, FormEvent, RefObject } from 'react';
import { LuLogIn, LuUserPlus } from 'react-icons/lu';
import { ROUTES } from '@criativoao/shared';
import type { AccountType, FieldErrors, RegisterFields } from '@criativoao/shared';
import { Alert } from '@/components/ui/Feedback';
import { Button } from '@/components/ui/Button';
import { AppLink } from '@/components/ui/Link';
import { Icon } from '@/components/ui/Icon';
import { AccountTypePicker, PasswordField, TextField } from '@/components/ui/Fields';
import type { FormResult } from './auth-actions';

const FIELD_ORDER_LOGIN = ['identifier', 'password'] as const;
const FIELD_ORDER_REGISTER = ['accountType', 'displayName', 'email', 'username', 'password'] as const;
const firstInvalid = (errors: FieldErrors, order: readonly string[]): string | undefined => order.find((k) => errors[k]);

export interface LoginValues { identifier: string; password: string }
export interface RegisterValues extends Omit<RegisterFields, 'accountType'> { accountType: AccountType | '' }

/** Resumo de erros: aparece no topo e recebe o foco, para leitores de ecrã anunciarem o que falhou. */
function ErrorSummary({ formError, errors, order, labels, alertRef }: { formError: string | undefined; errors: FieldErrors; order: readonly string[]; labels: Record<string, string>; alertRef: RefObject<HTMLDivElement | null> }) {
  const list = order.filter((k) => errors[k]);
  if (!formError && list.length === 0) return null;
  return (
    <Alert tone="error" title={formError ?? 'Corrija os campos assinalados'} alertRef={alertRef}>
      {!formError && list.length > 0 ? <ul className="list-disc pl-5">{list.map((k) => <li key={k}><a href={`#${k === 'accountType' ? 'accountType-reader' : k}`} className="text-on-danger-soft underline">{labels[k]}: {errors[k]}</a></li>)}</ul> : null}
    </Alert>
  );
}

export function LoginFormView({ values, errors, formError, submitting, onChange, onSubmit, alertRef }: {
  values: LoginValues; errors: FieldErrors; formError?: string | undefined; submitting: boolean; onChange: (k: keyof LoginValues, v: string) => void; onSubmit: (e: FormEvent) => void; alertRef: RefObject<HTMLDivElement | null>;
}) {
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5" aria-busy={submitting || undefined}>
      <ErrorSummary formError={formError} errors={errors} order={FIELD_ORDER_LOGIN} labels={{ identifier: 'Email ou utilizador', password: 'Password' }} alertRef={alertRef} />
      <TextField id="identifier" name="identifier" label="Email ou nome de utilizador" autoComplete="username" autoCapitalize="none" spellCheck={false} required value={values.identifier} error={errors['identifier']} onChange={(e: ChangeEvent<HTMLInputElement>) => onChange('identifier', e.target.value)} />
      <PasswordField id="password" name="password" label="Password" autoComplete="current-password" required value={values.password} error={errors['password']} onChange={(e: ChangeEvent<HTMLInputElement>) => onChange('password', e.target.value)} />
      <Button type="submit" fullWidth loading={submitting} loadingLabel="A entrar"><Icon as={LuLogIn} size="sm" />Entrar</Button>
      <p className="text-center text-sm text-ink-muted">Ainda não tem conta? <AppLink href={ROUTES.register} className="font-medium">Criar conta</AppLink></p>
    </form>
  );
}

export function LoginForm({ onSuccess, login }: { onSuccess: (user: Extract<FormResult, { ok: true }>['user']) => void; login: (f: LoginValues) => Promise<FormResult> }) {
  const [values, setValues] = useState<LoginValues>({ identifier: '', password: '' });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);
  const alertRef = useRef<HTMLDivElement | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true); setFormError(undefined);
    const r = await login(values);
    setSubmitting(false);
    if (r.ok) { onSuccess(r.user); return; }
    setErrors(r.fieldErrors); setFormError(r.formError);
    queueMicrotask(() => { const id = firstInvalid(r.fieldErrors, FIELD_ORDER_LOGIN); if (r.formError || !id) alertRef.current?.focus(); else document.getElementById(id)?.focus(); });
  }
  return <LoginFormView values={values} errors={errors} formError={formError} submitting={submitting} alertRef={alertRef} onSubmit={submit} onChange={(k, v) => { setValues((p) => ({ ...p, [k]: v })); setErrors((p) => ({ ...p, [k]: '' })); }} />;
}

export function RegisterFormView({ values, errors, formError, submitting, onChange, onSubmit, alertRef }: {
  values: RegisterValues; errors: FieldErrors; formError?: string | undefined; submitting: boolean; onChange: <K extends keyof RegisterValues>(k: K, v: RegisterValues[K]) => void; onSubmit: (e: FormEvent) => void; alertRef: RefObject<HTMLDivElement | null>;
}) {
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5" aria-busy={submitting || undefined}>
      <ErrorSummary formError={formError} errors={errors} order={FIELD_ORDER_REGISTER} labels={{ accountType: 'Tipo de conta', displayName: 'Nome', email: 'Email', username: 'Utilizador', password: 'Password' }} alertRef={alertRef} />
      <AccountTypePicker value={values.accountType} onChange={(v) => onChange('accountType', v)} error={errors['accountType']} />
      <TextField id="displayName" name="displayName" label="Nome de apresentação" hint="Como quer que o seu nome apareça." autoComplete="name" required maxLength={60} value={values.displayName} error={errors['displayName']} onChange={(e: ChangeEvent<HTMLInputElement>) => onChange('displayName', e.target.value)} />
      <TextField id="email" name="email" type="email" inputMode="email" label="Email" autoComplete="email" autoCapitalize="none" spellCheck={false} required value={values.email} error={errors['email']} onChange={(e: ChangeEvent<HTMLInputElement>) => onChange('email', e.target.value)} />
      <TextField id="username" name="username" label="Nome de utilizador" hint="Letras minúsculas, números e _. Faz parte do endereço do seu perfil." autoComplete="username" autoCapitalize="none" spellCheck={false} required maxLength={30} value={values.username} error={errors['username']} onChange={(e: ChangeEvent<HTMLInputElement>) => onChange('username', e.target.value)} />
      <PasswordField id="password" name="password" label="Password" hint="Mínimo de 10 caracteres. Uma frase longa é mais segura do que uma palavra complicada." autoComplete="new-password" required value={values.password} error={errors['password']} onChange={(e: ChangeEvent<HTMLInputElement>) => onChange('password', e.target.value)} />
      <Button type="submit" fullWidth loading={submitting} loadingLabel="A criar conta"><Icon as={LuUserPlus} size="sm" />Criar conta</Button>
      <p className="text-center text-sm text-ink-muted">Já tem conta? <AppLink href={ROUTES.login} className="font-medium">Entrar</AppLink></p>
    </form>
  );
}

export function RegisterForm({ initialType, onSuccess, register }: { initialType: AccountType | ''; onSuccess: (user: Extract<FormResult, { ok: true }>['user'], type: AccountType) => void; register: (f: RegisterFields) => Promise<FormResult> }) {
  const [values, setValues] = useState<RegisterValues>({ email: '', username: '', displayName: '', password: '', accountType: initialType });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);
  const alertRef = useRef<HTMLDivElement | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true); setFormError(undefined);
    const r = await register(values);
    setSubmitting(false);
    if (r.ok) { onSuccess(r.user, values.accountType === 'author' ? 'author' : 'reader'); return; }
    setErrors(r.fieldErrors); setFormError(r.formError);
    queueMicrotask(() => { alertRef.current?.focus(); });
  }
  return <RegisterFormView values={values} errors={errors} formError={formError} submitting={submitting} alertRef={alertRef} onSubmit={submit} onChange={(k, v) => { setValues((p) => ({ ...p, [k]: v })); setErrors((p) => ({ ...p, [k]: '' })); }} />;
}
