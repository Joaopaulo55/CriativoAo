// Validação manual das entradas de autenticação (sem dependências).
// Nota: o contrato prevê Zod; será adotado quando houver rede para o instalar e testar (ver docs/09).
import { CONTROL_CHARS_RE, EMAIL_RE, RESERVED_USERNAMES as RESERVED, USERNAME_RE } from '@criativoao/shared';
import type { AccountType } from '@criativoao/shared';
import { validationError } from '../../lib/errors.ts';

export type { AccountType };
export interface RegisterInput { email: string; username: string; displayName: string; password: string; accountType: AccountType }
export interface LoginInput { identifier: string; password: string }


function obj(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw validationError('O corpo do pedido deve ser um objeto JSON.');
  return body as Record<string, unknown>;
}
function str(o: Record<string, unknown>, k: string, errors: Record<string, string>, max: number): string {
  const v = o[k];
  if (typeof v !== 'string') { errors[k] = 'Campo obrigatório (texto).'; return ''; }
  if (v.length > max) { errors[k] = `Máximo de ${max} caracteres.`; return ''; }
  return v;
}

export function parseRegister(body: unknown): RegisterInput {
  const o = obj(body); const errors: Record<string, string> = {};
  const email = str(o, 'email', errors, 254).trim().toLowerCase();
  if (!errors['email'] && !EMAIL_RE.test(email)) errors['email'] = 'Email inválido.';
  const username = str(o, 'username', errors, 30).trim().toLowerCase();
  if (!errors['username']) {
    if (!USERNAME_RE.test(username)) errors['username'] = 'Use 3 a 30 caracteres: letras minúsculas, números e _.';
    else if (RESERVED.has(username)) errors['username'] = 'Este nome de utilizador está reservado.';
  }
  const displayName = str(o, 'displayName', errors, 60).normalize('NFC').trim().replace(/\s+/g, ' ');
  if (!errors['displayName'] && (displayName.length < 1 || CONTROL_CHARS_RE.test(displayName))) errors['displayName'] = 'Nome de apresentação inválido (1 a 60 caracteres, sem caracteres de controlo).';
  const password = str(o, 'password', errors, 1024);
  const at = o['accountType'];
  if (at !== 'reader' && at !== 'author') errors['accountType'] = 'Escolha "reader" (leitor) ou "author" (escritor).';
  if (Object.keys(errors).length) throw validationError('Dados inválidos.', errors);
  return { email, username, displayName, password, accountType: at as AccountType };
}

export function parseLogin(body: unknown): LoginInput {
  const o = obj(body); const errors: Record<string, string> = {};
  const identifier = str(o, 'identifier', errors, 254).trim().toLowerCase();
  if (!errors['identifier'] && identifier.length === 0) errors['identifier'] = 'Campo obrigatório.';
  const password = str(o, 'password', errors, 1024);
  if (!errors['password'] && password.length === 0) errors['password'] = 'Campo obrigatório.';
  if (Object.keys(errors).length) throw validationError('Dados inválidos.', errors);
  return { identifier, password };
}
