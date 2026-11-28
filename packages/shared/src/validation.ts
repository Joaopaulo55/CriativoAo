// Regras de validação partilhadas por API (autoridade) e web (conveniência de UX).
// A API valida SEMPRE; o web usa estas regras só para dar feedback imediato.
export const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/;
export const USERNAME_RE = /^[a-z0-9_]{3,30}$/;
export const RESERVED_USERNAMES: ReadonlySet<string> = new Set(['admin', 'administrador', 'root', 'suporte', 'support', 'moderador', 'criativoao', 'crao', 'api', 'www', 'sistema', 'system', 'null', 'undefined']);
export const MAX_PASSWORD_LENGTH = 128; // limita o custo de hashing por pedido (DoS)
export const DEFAULT_PASSWORD_MIN_LENGTH = 10;
export const MAX_DISPLAY_NAME_LENGTH = 60;
export const MAX_EMAIL_LENGTH = 254;
// eslint-disable-next-line no-control-regex
export const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/; // controlo + bidi/zero-width (spoofing)

const COMMON_PASSWORDS: ReadonlySet<string> = new Set(['123456789', '1234567890', 'password', 'password1', 'passw0rd', 'qwertyuiop', '1q2w3e4r5t', 'senha12345', 'senha123456', 'iloveyou12', 'abcdefghij', '0123456789', '1111111111', 'criativoao', 'criativoao123']);

export interface PolicyContext { username?: string; email?: string | null; minLength: number }
export function checkPasswordPolicy(pw: string, ctx: PolicyContext): string[] {
  const problems: string[] = [];
  if (pw.length < ctx.minLength) problems.push(`A password deve ter pelo menos ${ctx.minLength} caracteres.`);
  if (pw.length > MAX_PASSWORD_LENGTH) problems.push(`A password não pode ter mais de ${MAX_PASSWORD_LENGTH} caracteres.`);
  const lower = pw.toLowerCase();
  if (COMMON_PASSWORDS.has(lower) || /^(.)\1+$/.test(pw)) problems.push('Essa password é demasiado comum.');
  if (ctx.username && ctx.username.length >= 4 && lower.includes(ctx.username.toLowerCase())) problems.push('A password não pode conter o nome de utilizador.');
  const local = ctx.email?.split('@')[0];
  if (local && local.length >= 4 && lower.includes(local.toLowerCase())) problems.push('A password não pode conter a parte inicial do email.');
  return problems;
}

export type FieldErrors = Record<string, string>;
export type AccountType = 'reader' | 'author';

export interface RegisterFields { email: string; username: string; displayName: string; password: string; accountType: AccountType | '' }
export interface NormalizedRegister { email: string; username: string; displayName: string; password: string; accountType: AccountType }

/** Normalização idêntica à da API (trim, minúsculas, espaços colapsados, NFC). */
export function normalizeRegister(f: RegisterFields): Omit<NormalizedRegister, 'accountType'> & { accountType: AccountType | '' } {
  return {
    email: f.email.trim().toLowerCase(), username: f.username.trim().toLowerCase(),
    displayName: f.displayName.normalize('NFC').trim().replace(/\s+/g, ' '), password: f.password, accountType: f.accountType,
  };
}

/** Devolve os erros por campo (vazio = válido). Mensagens em português, iguais às da API. */
export function validateRegister(f: RegisterFields, passwordMinLength = DEFAULT_PASSWORD_MIN_LENGTH): FieldErrors {
  const n = normalizeRegister(f); const e: FieldErrors = {};
  if (n.email.length === 0) e['email'] = 'Indique o seu email.';
  else if (n.email.length > MAX_EMAIL_LENGTH || !EMAIL_RE.test(n.email)) e['email'] = 'Email inválido.';
  if (n.username.length === 0) e['username'] = 'Escolha um nome de utilizador.';
  else if (!USERNAME_RE.test(n.username)) e['username'] = 'Use 3 a 30 caracteres: letras minúsculas, números e _.';
  else if (RESERVED_USERNAMES.has(n.username)) e['username'] = 'Este nome de utilizador está reservado.';
  if (n.displayName.length < 1 || CONTROL_CHARS_RE.test(n.displayName)) e['displayName'] = n.displayName.length === 0 ? 'Indique o seu nome de apresentação.' : 'Nome de apresentação inválido.';
  else if (n.displayName.length > MAX_DISPLAY_NAME_LENGTH) e['displayName'] = `Máximo de ${MAX_DISPLAY_NAME_LENGTH} caracteres.`;
  const pw = checkPasswordPolicy(n.password, { minLength: passwordMinLength, username: n.username, email: n.email });
  if (n.password.length === 0) e['password'] = 'Escolha uma password.'; else if (pw.length) e['password'] = pw.join(' ');
  if (n.accountType !== 'reader' && n.accountType !== 'author') e['accountType'] = 'Escolha se quer ler ou escrever.';
  return e;
}

export function validateLogin(f: { identifier: string; password: string }): FieldErrors {
  const e: FieldErrors = {};
  if (f.identifier.trim().length === 0) e['identifier'] = 'Indique o seu email ou nome de utilizador.';
  if (f.password.length === 0) e['password'] = 'Indique a sua password.';
  return e;
}
