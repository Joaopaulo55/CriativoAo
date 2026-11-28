import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LuBookOpen } from 'react-icons/lu';
import { Button, LinkButton } from './Button';
import { AccountTypePicker, PasswordField, TextField } from './Fields';
import { Alert, EmptyState, Skeleton, Spinner } from './Feedback';
import { Avatar, Badge, initialsOf } from './Display';
import { Icon } from './Icon';
import { Logo, LogoMark } from './Logo';
import { LinkProvider } from './Link';
import type { LinkComponent } from './Link';
import { render } from '@/test-utils/fixtures';
import { classesOf, find, parseHtml, textOf } from '@/test-utils/html';

const dom = (el: Parameters<typeof render>[0]) => parseHtml(render(el));
const one = (root: ReturnType<typeof parseHtml>, tag: string) => find(root, (n) => n.tag === tag)[0]!;

test('Button: type="button" por omissão (nunca submete sem querer); submit só quando pedido', () => {
  assert.equal(one(dom(<Button>Ok</Button>), 'button').attrs['type'], 'button'); assert.equal(one(dom(<Button type="submit">Ok</Button>), 'button').attrs['type'], 'submit');
});
test('Button em carregamento: desativado (sem duplo envio), aria-busy e texto para leitores de ecrã', () => {
  const b = one(dom(<Button loading loadingLabel="A guardar">Guardar</Button>), 'button');
  assert.ok('disabled' in b.attrs); assert.equal(b.attrs['aria-busy'], 'true'); assert.match(textOf(b), /A guardar/); assert.match(textOf(b), /Guardar/);
  assert.ok(!('aria-busy' in one(dom(<Button>x</Button>), 'button').attrs));
});
test('Button/LinkButton: alvo tátil ≥ 44px (min-h 2.75rem), variantes distintas', () => {
  assert.ok(classesOf(one(dom(<Button>x</Button>), 'button')).includes('min-h-[2.75rem]'));
  assert.notDeepEqual(classesOf(one(dom(<Button variant="primary">x</Button>), 'button')), classesOf(one(dom(<Button variant="secondary">x</Button>), 'button')));
  const a = one(dom(<LinkButton href="/entrar">Entrar</LinkButton>), 'a'); assert.equal(a.attrs['href'], '/entrar'); assert.ok(classesOf(a).includes('min-h-[2.75rem]'));
});
test('LinkProvider: os componentes usam o componente de link injetado (next/link na app, <a> nos testes)', () => {
  const Custom: LinkComponent = ({ href, children, className }) => <a href={href} className={className} data-custom="sim">{children}</a>;
  assert.equal(one(dom(<LinkProvider component={Custom}><LinkButton href="/x">x</LinkButton></LinkProvider>), 'a').attrs['data-custom'], 'sim');
  assert.equal(one(dom(<LinkButton href="/x">x</LinkButton>), 'a').attrs['data-custom'], undefined);
});
test('TextField: label ligada ao input, dica e erro ligados por aria-describedby, aria-invalid, 16px, sem "required" nativo', () => {
  const r = dom(<TextField id="email" label="Email" hint="Use o seu email." error="Email inválido." required />);
  const input = one(r, 'input'); const label = one(r, 'label');
  assert.equal(label.attrs['for'], 'email'); assert.equal(input.attrs['id'], 'email'); assert.equal(input.attrs['aria-invalid'], 'true'); assert.equal(input.attrs['aria-required'], 'true');
  assert.equal(input.attrs['aria-describedby'], 'email-hint email-error'); assert.ok(!('required' in input.attrs), 'a validação é nossa (noValidate), sem balões do browser');
  assert.ok(find(r, (n) => n.attrs['id'] === 'email-hint').length === 1 && find(r, (n) => n.attrs['id'] === 'email-error').length === 1);
  assert.ok(classesOf(input).includes('text-base'), '16px evita zoom automático no iOS'); assert.match(textOf(label), /Email/);
  const star = find(r, (n) => n.attrs['aria-hidden'] === 'true' && textOf(n).includes('*')); assert.equal(star.length, 1, 'o asterisco é decorativo');
});
test('TextField sem erro: sem aria-invalid nem aria-describedby; passa atributos nativos (autocomplete, maxlength)', () => {
  const input = one(dom(<TextField id="n" label="Nome" autoComplete="name" maxLength={60} />), 'input');
  assert.ok(!('aria-invalid' in input.attrs) && !('aria-describedby' in input.attrs)); assert.equal(input.attrs['autocomplete'], 'name'); assert.equal(input.attrs['maxlength'], '60');
});
test('PasswordField: type=password, botão de mostrar com nome acessível e aria-pressed; sem correção ortográfica', () => {
  const r = dom(<PasswordField id="pw" label="Password" autoComplete="new-password" error="Curta." />);
  const input = one(r, 'input'); const btn = one(r, 'button');
  assert.equal(input.attrs['type'], 'password'); assert.equal(input.attrs['autocomplete'], 'new-password'); assert.equal(input.attrs['spellcheck'], 'false'); assert.equal(input.attrs['aria-describedby'], 'pw-error');
  assert.equal(btn.attrs['type'], 'button'); assert.equal(btn.attrs['aria-pressed'], 'false'); assert.equal(btn.attrs['aria-label'], 'Mostrar password');
});
test('AccountTypePicker: <fieldset>+<legend>, 2 rádios nativos com o mesmo nome, labels ligadas, estado "checked" e erro ligado', () => {
  const r = dom(<AccountTypePicker value="author" onChange={() => undefined} error="Escolha uma opção." />);
  assert.equal(find(r, (n) => n.tag === 'fieldset').length, 1); assert.match(textOf(one(r, 'legend')), /Como quer usar/);
  const radios = find(r, (n) => n.tag === 'input'); assert.equal(radios.length, 2); assert.ok(radios.every((x) => x.attrs['type'] === 'radio' && x.attrs['name'] === 'accountType'));
  assert.deepEqual(radios.map((x) => 'checked' in x.attrs), [false, true]);
  for (const x of radios) assert.equal(find(r, (n) => n.tag === 'label' && n.attrs['for'] === x.attrs['id']).length, 1);
  assert.equal(one(r, 'fieldset').attrs['aria-describedby'], 'accountType-error'); assert.match(textOf(r), /Quero ler[\s\S]*Quero escrever/);
});
test('Alert: erro => role="alert"; informação/sucesso/aviso => role="status"; ícone decorativo', () => {
  const role = (tone: 'error' | 'info' | 'success' | 'warning') => find(dom(<Alert tone={tone} title="T">m</Alert>), (n) => n.attrs['role'] !== undefined)[0]!.attrs['role'];
  assert.deepEqual((['error', 'info', 'success', 'warning'] as const).map(role), ['alert', 'status', 'status', 'status']);
  const r = dom(<Alert tone="error" title="Erro">msg</Alert>); assert.equal(find(r, (n) => n.tag === 'svg').every((s) => s.attrs['aria-hidden'] === 'true'), true); assert.equal(find(r, (n) => n.attrs['role'] === 'alert')[0]!.attrs['tabindex'], '-1');
});
test('Spinner e Skeleton: spinner anuncia-se; skeleton é escondido dos leitores de ecrã e respeita prefers-reduced-motion', () => {
  const s = dom(<Spinner label="A carregar obras" />); assert.equal(find(s, (n) => n.attrs['role'] === 'status').length, 1); assert.match(textOf(s), /A carregar obras/); assert.ok(classesOf(find(s, (n) => n.tag === 'svg')[0]!).includes('motion-reduce:animate-none'));
  const k = one(dom(<Skeleton className="h-4" />), 'div'); assert.equal(k.attrs['aria-hidden'], 'true'); assert.ok(classesOf(k).includes('motion-reduce:animate-none'));
});
test('EmptyState: título no nível pedido, ação opcional', () => {
  assert.equal(find(dom(<EmptyState icon={LuBookOpen} title="Vazio" level={1}>d</EmptyState>), (n) => n.tag === 'h1').length, 1);
  assert.equal(find(dom(<EmptyState icon={LuBookOpen} title="Vazio">d</EmptyState>), (n) => n.tag === 'h2').length, 1);
});
test('Avatar/iniciais: nomes com acentos, um nome só, vazio, espaços extra; avatar é decorativo', () => {
  assert.deepEqual(['Ana Silva', 'joão', '   ', 'Álvaro de Sousa', '  maria   luísa   costa ', 'Édgar'].map(initialsOf), ['AS', 'J', '?', 'ÁS', 'MC', 'É']);
  assert.equal(one(dom(<Avatar name="Ana Silva" />), 'span').attrs['aria-hidden'], 'true'); assert.equal(textOf(dom(<Badge tone="gold">Escritor</Badge>)), 'Escritor');
});
test('Icon: sempre decorativo (aria-hidden, não focável) e com tamanho por prop', () => {
  const svg = find(dom(<Icon as={LuBookOpen} size="lg" />), (n) => n.tag === 'svg')[0]!;
  assert.equal(svg.attrs['aria-hidden'], 'true'); assert.equal(svg.attrs['focusable'], 'false'); assert.ok(classesOf(svg).includes('h-6') && classesOf(svg).includes('w-6') && !classesOf(svg).includes('h-5'));
});
test('Logo: marca SVG decorativa; ligação com nome acessível; duas identidades com cores diferentes', () => {
  const a = dom(<Logo app="criativoao" href="/" />); const link = one(a, 'a'); assert.match(link.attrs['aria-label']!, /CriativoAO/); assert.equal(find(a, (n) => n.tag === 'svg')[0]!.attrs['aria-hidden'], 'true');
  const fill = (app: 'criativoao' | 'crao') => find(dom(<LogoMark app={app} />), (n) => n.tag === 'rect')[0]!.attrs['fill'];
  assert.notEqual(fill('criativoao'), fill('crao')); assert.match(textOf(dom(<Logo app="crao" />)), /CRAO/);
});
