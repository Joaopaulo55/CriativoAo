import { LuBookOpen, LuLibrary, LuPenLine } from 'react-icons/lu';
import { ROUTES } from '@criativoao/shared';
import type { AuthState } from '@/features/auth/auth-state';
import { Card } from '@/components/ui/Display';
import { EmptyState, Skeleton } from '@/components/ui/Feedback';
import { Icon } from '@/components/ui/Icon';
import { LinkButton } from '@/components/ui/Button';

const registerHref = (tipo: 'leitor' | 'escritor') => `${ROUTES.register}?tipo=${tipo}`;

export function HomeView({ auth }: { auth: AuthState }) {
  return (
    <div className="space-y-12">
      <section aria-labelledby="titulo-inicio" className="rounded-3xl bg-primary-soft px-6 py-10 sm:px-10 sm:py-14">
        <p className="mb-3 text-sm font-semibold uppercase tracking-wide text-on-primary-soft">CriativoAO</p>
        <h1 id="titulo-inicio" className="max-w-3xl text-4xl font-semibold leading-tight text-on-primary-soft sm:text-5xl">Histórias que nascem aqui.</h1>
        <p className="mt-4 max-w-prose text-lg text-on-primary-soft">Um espaço para ler e acompanhar novelas e histórias seriadas em português. E, se escreve, o CRAO é o seu estúdio para criar e publicar.</p>
        <div className="mt-8">
          {auth.status === 'loading' ? <Skeleton className="h-11 w-64" /> : null}
          {auth.status === 'authenticated' ? (
            <div className="flex flex-wrap items-center gap-3">
              <p className="w-full text-lg font-medium text-on-primary-soft">Bem-vindo de volta, {auth.user.displayName}.</p>
              <LinkButton href={ROUTES.account}>A minha conta</LinkButton>
              {auth.user.capabilities.canUseCrao ? <LinkButton href={ROUTES.crao} variant="secondary">Abrir o estúdio CRAO</LinkButton> : null}
            </div>
          ) : null}
          {auth.status === 'anonymous' || auth.status === 'error' ? (
            <div className="flex flex-wrap gap-3">
              <LinkButton href={registerHref('leitor')}>Criar conta de leitor</LinkButton>
              <LinkButton href={registerHref('escritor')} variant="secondary">Sou escritor</LinkButton>
              <LinkButton href={ROUTES.login} variant="ghost">Já tenho conta</LinkButton>
            </div>
          ) : null}
        </div>
      </section>

      <section aria-labelledby="titulo-publicos" className="grid gap-5 md:grid-cols-2">
        <h2 id="titulo-publicos" className="sr-only">Para quem é o CriativoAO</h2>
        <Card as="article">
          <Icon as={LuBookOpen} size="lg" className="text-primary" />
          <h3 className="mt-3 text-xl font-semibold">Para quem lê</h3>
          <p className="mt-2 text-ink-muted">Descobrir histórias, seguir os escritores de que gosta e ler com conforto, sobretudo no telemóvel.</p>
        </Card>
        <Card as="article">
          <Icon as={LuPenLine} size="lg" className="text-accent" />
          <h3 className="mt-3 text-xl font-semibold">Para quem escreve</h3>
          <p className="mt-2 text-ink-muted">Um estúdio para criar, organizar e publicar as suas obras. A mesma conta serve para escrever e para ler.</p>
        </Card>
      </section>

      <section aria-labelledby="titulo-catalogo">
        <h2 id="titulo-catalogo" className="mb-4 text-2xl font-semibold">Obras</h2>
        <EmptyState icon={LuLibrary} title="O catálogo ainda está vazio">
          Assim que os escritores publicarem as primeiras obras, elas aparecem aqui.
        </EmptyState>
      </section>
    </div>
  );
}
