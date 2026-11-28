import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateRegister, validateLogin, checkPasswordPolicy, normalizeRegister, MAX_PASSWORD_LENGTH } from '../src/validation.ts';

const ok = { email: 'Ana@Example.ao', username: 'Ana_Silva', displayName: '  Ana   Silva ', password: 'Frase-Longa-Segura-1', accountType: 'reader' as const };

test('registo válido: sem erros', () => { assert.deepEqual(validateRegister(ok), {}); });
test('normalização: minúsculas, trim, espaços colapsados', () => {
  const n = normalizeRegister(ok); assert.deepEqual([n.email, n.username, n.displayName], ['ana@example.ao', 'ana_silva', 'Ana Silva']);
});
test('campos vazios têm mensagens próprias', () => {
  const e = validateRegister({ email: '', username: '', displayName: '', password: '', accountType: '' });
  assert.deepEqual(Object.keys(e).sort(), ['accountType', 'displayName', 'email', 'password', 'username']);
  assert.match(e['email']!, /email/i); assert.match(e['accountType']!, /ler ou escrever/);
});
test('email, username (formato e reservados), nome (bidi/controlo/tamanho), tipo de conta', () => {
  assert.ok(validateRegister({ ...ok, email: 'x' })['email']); assert.ok(validateRegister({ ...ok, email: 'a b@x.ao' })['email']);
  assert.ok(validateRegister({ ...ok, username: 'ab' })['username']); assert.ok(validateRegister({ ...ok, username: 'com espaço' })['username']);
  assert.match(validateRegister({ ...ok, username: 'Admin' })['username']!, /reservado/);
  assert.ok(validateRegister({ ...ok, displayName: 'Ana\u202Eevil' })['displayName']); assert.ok(validateRegister({ ...ok, displayName: 'x'.repeat(61) })['displayName']);
  assert.ok(validateRegister({ ...ok, accountType: '' })['accountType']);
});
test('política de passwords: curta, comum, igual ao username/email, demasiado longa', () => {
  const pw = (password: string, o: object = {}) => validateRegister({ ...ok, password, ...o })['password'];
  assert.match(pw('curta')!, /pelo menos 10/); assert.match(pw('password1')!, /pelo menos|comum/); assert.match(pw('aaaaaaaaaaaa')!, /comum/);
  assert.match(pw('ana_silva-12345')!, /nome de utilizador/); assert.match(pw('example-ana-1234', { email: 'example@x.ao' })!, /email/);
  assert.match(pw('x'.repeat(MAX_PASSWORD_LENGTH + 1))!, /mais de/); assert.equal(pw('Frase-Longa-Segura-1'), undefined);
  assert.deepEqual(checkPasswordPolicy('abc', { minLength: 3 }), []);
});
test('login: campos obrigatórios', () => {
  assert.deepEqual(validateLogin({ identifier: 'ana', password: 'x' }), {}); assert.deepEqual(Object.keys(validateLogin({ identifier: ' ', password: '' })).sort(), ['identifier', 'password']);
});
