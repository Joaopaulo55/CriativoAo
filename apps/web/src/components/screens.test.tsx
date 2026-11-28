import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIXTURES, render } from '@/test-utils/fixtures';
import { classesOf, find, parseHtml, textOf } from '@/test-utils/html';
import type { HNode } from '@/test-utils/html';
import { loginHref } from '@/features/auth/Guards';

const screen = (name: string): HNode => { const f = FIXTURES.find((x) => x.name === name); assert.ok(f, `fixture ${name}`); return parseHtml(render(f.element)); };
const links = (root: HNode, within?: string) => find(within ? find(root, (n) => n.tag === within)[0]! : root, (n) => n.tag === 'a').map((a) => a.attrs['href']);
const byId = (root: HNode, id: string) => find(root, (n) => n.attrs['id'] === id)[0];

test('Home (anónimo): uma só h1, CTAs reais para registo (leitor/escritor) e entrada, catálogo vazio honesto', () => {
  const r = screen('home-anonimo');
  assert.equal(find(r, (n) => n.tag === 'h1').length, 1); assert.match(textOf(find(r, (n) => n.tag === 'h1')[0]!), /Histórias que nascem aqui/);
  const main = links(r, 'main'); for (const h of ['/registo?tipo=leitor', '/registo?tipo=escritor', '/entrar']) assert.ok(main.includes(h), `falta ${h}`);
  assert.match(textOf(r), /O catálogo ainda está vazio/); assert.ok(!main.includes('/conta') && !main.includes('/crao'));
});
test('Home: a carregar não mostra CTAs; autenticado cumprimenta; estúdio só para escritores', () => {
  assert.ok(!links(screen('home-a-carregar'), 'main').some((h) => h?.startsWith('/registo')));
  const leitor = screen('home-leitor'); assert.match(textOf(leitor), /Bem-vindo de volta, Ana Silva/); assert.ok(links(leitor, 'main').includes('/conta') && !links(leitor, 'main').includes('/crao'));
  const esc = screen('home-escritor'); assert.ok(links(esc, 'main').includes('/crao') && links(esc, 'main').includes('/conta')); assert.match(textOf(esc), /João Paulo/);
  assert.ok(links(screen('home-erro'), 'main').includes('/entrar'), 'com erro de rede ainda se pode tentar entrar');
});
test('Entrar: campos com autocomplete corretos, formulário noValidate, submit real, ligação para registo', () => {
  const r = screen('entrar-vazio'); const form = find(r, (n) => n.tag === 'form')[0]!;
  assert.ok('novalidate' in form.attrs); assert.equal(byId(r, 'identifier')!.attrs['autocomplete'], 'username'); assert.equal(byId(r, 'password')!.attrs['autocomplete'], 'current-password');
  assert.equal(find(r, (n) => n.tag === 'button' && n.attrs['type'] === 'submit').length, 1); assert.ok(links(r).includes('/registo'));
});
test('Entrar com erros: resumo com role=alert; erro ligado ao campo por aria-describedby; envio em curso desativa o botão', () => {
  const r = screen('entrar-erros'); assert.equal(find(r, (n) => n.attrs['role'] === 'alert').length, 1); assert.match(textOf(r), /incorretos/);
  assert.equal(byId(r, 'password')!.attrs['aria-invalid'], 'true'); assert.equal(byId(r, 'password')!.attrs['aria-describedby'], 'password-error'); assert.ok(byId(r, 'password-error'));
  const sending = screen('entrar-a-enviar'); const submit = find(sending, (n) => n.tag === 'button' && n.attrs['type'] === 'submit')[0]!; assert.ok('disabled' in submit.attrs); assert.equal(submit.attrs['aria-busy'], 'true');
});
test('Registo: tipo de conta (leitor/escritor), autocomplete corretos, dicas, password nova', () => {
  const r = screen('registo-vazio'); assert.equal(find(r, (n) => n.tag === 'input' && n.attrs['type'] === 'radio').length, 2);
  assert.deepEqual(['displayName', 'email', 'username', 'password'].map((id) => byId(r, id)!.attrs['autocomplete']), ['name', 'email', 'username', 'new-password']);
  assert.equal(byId(r, 'email')!.attrs['type'], 'email'); assert.equal(byId(r, 'email')!.attrs['inputmode'], 'email'); assert.ok(byId(r, 'username-hint') && byId(r, 'password-hint')); assert.match(textOf(byId(r, 'password-hint')!), /10 caracteres/);
  assert.equal(find(r, (n) => n.attrs['role'] === 'alert').length, 0, 'sem erros, sem alerta');
});
test('Registo com erros: resumo com ligações para CADA campo inválido e todos esses campos existem', () => {
  const r = screen('registo-escritor-com-erros'); const alert = find(r, (n) => n.attrs['role'] === 'alert')[0]!;
  const anchors = find(alert, (n) => n.tag === 'a').map((a) => a.attrs['href']!.slice(1)); assert.deepEqual(anchors.sort(), ['displayName', 'email', 'password', 'username'].sort());
  for (const id of anchors) assert.ok(byId(r, id), `o campo #${id} deve existir para a âncora funcionar`);
  assert.ok(find(r, (n) => n.tag === 'input' && n.attrs['value'] === 'author' && 'checked' in n.attrs).length === 1);
  const conflito = screen('registo-conflito-email'); assert.match(textOf(byId(conflito, 'email-error')!), /já está registado/);
});
test('Conta: email em falta explicado, papéis legíveis, estúdio só para escritores, ações de sessão, erro visível', () => {
  const l = screen('conta-leitor'); assert.match(textOf(l), /@ana_silva/); assert.match(textOf(l), /ana@example\.test/); assert.match(textOf(l), /Leitor/); assert.ok(!links(l, 'main').includes('/crao'));
  assert.match(textOf(find(l, (n) => n.tag === 'button' && textOf(n).includes('Terminar sessão'))[0]!), /Terminar sessão/);
  assert.ok(!textOf(l).includes('Sim, terminar tudo'), 'a confirmação só aparece depois de pedir');
  const e = screen('conta-escritor-erro'); assert.match(textOf(e), /Não definido/); assert.match(textOf(e), /Escritor/); assert.ok(links(e, 'main').includes('/crao')); assert.match(textOf(find(e, (n) => n.attrs['role'] === 'alert')[0]!), /contactar o servidor/);
});
test('Guardas: sem sessão => ligação de login com ?next codificado; a verificar => estado "status"; erro => botão de repetir; leitor no CRAO => explicação', () => {
  assert.equal(loginHref('/conta'), '/entrar?next=%2Fconta');
  const anon = screen('conta-sem-sessao'); assert.ok(links(anon, 'main').includes('/entrar?next=%2Fconta') && links(anon, 'main').includes('/registo'));
  assert.ok(find(screen('conta-a-verificar-sessao'), (n) => n.attrs['role'] === 'status' && n.attrs['aria-busy'] === 'true').length >= 1);
  const err = screen('conta-erro-de-rede'); assert.ok(find(err, (n) => n.tag === 'button' && textOf(n).includes('Tentar novamente')).length === 1); assert.match(textOf(err), /contactar o servidor/);
  assert.match(textOf(screen('crao-so-para-escritores')), /Esta área é para escritores/);
});
test('Painel CRAO: identidade do estúdio, saudação, estado "em construção" honesto (sem botões inventados)', () => {
  const r = screen('crao-painel'); assert.ok(find(r, (n) => n.attrs['data-app'] === 'crao').length === 1); assert.match(textOf(find(r, (n) => n.tag === 'h1')[0]!), /Olá, João/);
  assert.match(textOf(r), /em construção/); const main = find(r, (n) => n.tag === 'main')[0]!; assert.equal(find(main, (n) => n.tag === 'button' || n.tag === 'a').length, 0, 'o painel ainda não tem ações que não existam');
  assert.ok(links(r).includes('/') && links(r).includes('/crao'));
});
test('Moldura CriativoAO: salto para conteúdo é o 1.º link, <main id="conteudo">, landmarks com nomes distintos, ações por estado', () => {
  const r = screen('home-leitor'); const firstLink = find(r, (n) => n.tag === 'a')[0]!; assert.equal(firstLink.attrs['href'], '#conteudo'); assert.equal(find(r, (n) => n.tag === 'main' && n.attrs['id'] === 'conteudo').length, 1);
  const navLabels = find(r, (n) => n.tag === 'nav').map((n) => n.attrs['aria-label']); assert.deepEqual(navLabels, ['Principal', 'Principal (telemóvel)']);
  assert.ok(find(r, (n) => n.tag === 'button' && textOf(n).trim() === 'Sair').length === 1); assert.ok(!textOf(find(screen('home-anonimo'), (n) => n.tag === 'header')[0]!).includes('Sair'));
  assert.ok(textOf(find(screen('home-anonimo'), (n) => n.tag === 'header')[0]!).includes('Criar conta'));
  const cur = find(screen('conta-leitor'), (n) => n.attrs['aria-current'] === 'page'); assert.ok(cur.length >= 2 && cur.every((a) => a.attrs['href'] === '/conta'), 'item ativo marcado no cabeçalho e na barra inferior');
});
test('Barra inferior (telemóvel): oculta a partir de md, respeita a área segura, colunas = nº de itens', () => {
  const nav = find(screen('home-escritor'), (n) => n.tag === 'nav' && n.attrs['aria-label'] === 'Principal (telemóvel)')[0]!;
  assert.ok(classesOf(nav).includes('md:hidden') && classesOf(nav).includes('pb-[env(safe-area-inset-bottom)]') && classesOf(nav).includes('fixed'));
  assert.match(find(nav, (n) => n.tag === 'ul')[0]!.attrs['style']!, /repeat\(3,/);
});
test('Moldura CRAO: barra lateral com navegação "Estúdio", voltar ao CriativoAO, sair; item ativo marcado', () => {
  const r = screen('crao-painel'); const aside = find(r, (n) => n.tag === 'aside')[0]!;
  assert.equal(find(aside, (n) => n.tag === 'nav')[0]!.attrs['aria-label'], 'Estúdio'); assert.ok(links(aside).includes('/') && textOf(aside).includes('Ir para o CriativoAO') && textOf(aside).includes('Sair'));
  assert.ok(find(aside, (n) => n.attrs['aria-current'] === 'page').length === 1); assert.ok(classesOf(aside).includes('hidden') && classesOf(aside).includes('lg:flex'));
});
test('404 e erro: ligação para o início; erro mostra referência e botão para tentar novamente, sem detalhes técnicos', () => {
  assert.ok(links(screen('nao-encontrada')).includes('/')); const e = screen('erro-inesperado');
  assert.match(textOf(e), /Código de referência: abc123/); assert.ok(find(e, (n) => n.tag === 'button' && textOf(n).includes('Tentar novamente')).length === 1);
});
