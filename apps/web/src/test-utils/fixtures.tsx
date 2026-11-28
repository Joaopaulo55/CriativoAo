// Ecrãs e estados renderizáveis SEM Next (para testes, verificações de CSS/contraste e pré-visualização).
// Os dados de utilizador aqui são de EXEMPLO e só existem em testes/pré-visualizações, nunca na aplicação.
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { MeDto } from '@criativoao/shared';
import type { AuthState } from '@/features/auth/auth-state';
import { AuthGateView, AuthorGateView } from '@/features/auth/Guards';
import { LoginFormView, RegisterFormView } from '@/features/auth/forms';
import { HomeView } from '@/components/views/HomeView';
import { AccountView } from '@/components/views/AccountView';
import { CraoDashboardView } from '@/components/views/CraoDashboardView';
import { SiteChromeView } from '@/components/shell/SiteChrome';
import { CraoShellView } from '@/components/shell/CraoShell';
import { StyleGuide } from '@/components/StyleGuide';
import NotFound from '@/app/not-found';
import ErrorPage from '@/app/error';

export const reader: MeDto = { id: 'u1', username: 'ana_silva', email: 'ana@example.test', emailVerified: false, displayName: 'Ana Silva', bio: null, roles: ['reader'], capabilities: { canUseCrao: false, canModerate: false, isAdmin: false } };
export const author: MeDto = { ...reader, id: 'u2', username: 'joao_paulo', email: null, displayName: 'João Paulo', roles: ['reader', 'author'], capabilities: { canUseCrao: true, canModerate: false, isAdmin: false } };
export const anon: AuthState = { status: 'anonymous' };
export const loading: AuthState = { status: 'loading' };
export const authedReader: AuthState = { status: 'authenticated', user: reader };
export const authedAuthor: AuthState = { status: 'authenticated', user: author };
export const failed: AuthState = { status: 'error', message: 'Não foi possível contactar o servidor. Verifique a ligação à internet e tente novamente.' };

const noop = () => undefined;
const ref = { current: null };
const toggle = <button type="button" aria-label="Alternar entre tema claro e escuro">T</button>;
const chrome = (auth: AuthState, path: string, child: ReactNode) => <SiteChromeView auth={auth} pathname={path} themeToggle={toggle} onLogout={noop}>{child}</SiteChromeView>;

export interface Fixture { name: string; element: ReactNode }
export const FIXTURES: Fixture[] = [
  { name: 'home-anonimo', element: chrome(anon, '/', <HomeView auth={anon} />) },
  { name: 'home-a-carregar', element: chrome(loading, '/', <HomeView auth={loading} />) },
  { name: 'home-erro', element: chrome(failed, '/', <HomeView auth={failed} />) },
  { name: 'home-leitor', element: chrome(authedReader, '/', <HomeView auth={authedReader} />) },
  { name: 'home-escritor', element: chrome(authedAuthor, '/', <HomeView auth={authedAuthor} />) },
  { name: 'entrar-vazio', element: <LoginFormView values={{ identifier: '', password: '' }} errors={{}} submitting={false} onChange={noop} onSubmit={noop} alertRef={ref} /> },
  { name: 'entrar-erros', element: <LoginFormView values={{ identifier: 'ana', password: '' }} errors={{ password: 'Indique a sua password.' }} formError="Email, nome de utilizador ou password incorretos." submitting={false} onChange={noop} onSubmit={noop} alertRef={ref} /> },
  { name: 'entrar-a-enviar', element: <LoginFormView values={{ identifier: 'ana', password: 'x' }} errors={{}} submitting onChange={noop} onSubmit={noop} alertRef={ref} /> },
  { name: 'registo-vazio', element: <RegisterFormView values={{ email: '', username: '', displayName: '', password: '', accountType: '' }} errors={{}} submitting={false} onChange={noop} onSubmit={noop} alertRef={ref} /> },
  { name: 'registo-escritor-com-erros', element: <RegisterFormView values={{ email: 'x', username: 'Ana', displayName: '', password: 'curta', accountType: 'author' }} errors={{ email: 'Email inválido.', username: 'Use 3 a 30 caracteres: letras minúsculas, números e _.', displayName: 'Indique o seu nome de apresentação.', password: 'A password deve ter pelo menos 10 caracteres.' }} submitting={false} onChange={noop} onSubmit={noop} alertRef={ref} /> },
  { name: 'registo-conflito-email', element: <RegisterFormView values={{ email: 'a@x.ao', username: 'ana_silva', displayName: 'Ana', password: 'Frase-Longa-Segura-1', accountType: 'reader' }} errors={{ email: 'Este email já está registado.' }} submitting={false} onChange={noop} onSubmit={noop} alertRef={ref} /> },
  { name: 'conta-leitor', element: chrome(authedReader, '/conta', <AccountView user={reader} busy={false} onLogout={noop} onLogoutAll={noop} />) },
  { name: 'conta-escritor-erro', element: chrome(authedAuthor, '/conta', <AccountView user={author} busy={false} error="Não foi possível contactar o servidor." onLogout={noop} onLogoutAll={noop} />) },
  { name: 'conta-sem-sessao', element: chrome(anon, '/conta', <AuthGateView state={anon} path="/conta" onRetry={noop}>x</AuthGateView>) },
  { name: 'conta-a-verificar-sessao', element: chrome(loading, '/conta', <AuthGateView state={loading} path="/conta" onRetry={noop}>x</AuthGateView>) },
  { name: 'conta-erro-de-rede', element: chrome(failed, '/conta', <AuthGateView state={failed} path="/conta" onRetry={noop}>x</AuthGateView>) },
  { name: 'crao-so-para-escritores', element: chrome(authedReader, '/crao', <AuthorGateView state={authedReader}>x</AuthorGateView>) },
  { name: 'crao-painel', element: <CraoShellView user={author} pathname="/crao" themeToggle={toggle} onLogout={noop}><CraoDashboardView user={author} /></CraoShellView> },
  { name: 'nao-encontrada', element: <NotFound /> },
  { name: 'erro-inesperado', element: <ErrorPage error={Object.assign(new Error('x'), { digest: 'abc123' })} reset={noop} /> },
  { name: 'guia-de-estilo', element: <div data-app="criativoao" className="bg-bg text-ink"><StyleGuide /></div> },
];
export const render = (el: ReactNode): string => renderToStaticMarkup(<>{el}</>);
export const renderAll = (): Array<{ name: string; html: string }> => FIXTURES.map((f) => ({ name: f.name, html: render(f.element) }));
