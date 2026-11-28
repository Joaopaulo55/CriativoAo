import { LuCompass } from 'react-icons/lu';
import { ROUTES } from '@criativoao/shared';
import { EmptyState } from '@/components/ui/Feedback';
import { LinkButton } from '@/components/ui/Button';
import { Logo } from '@/components/ui/Logo';

export default function NotFound() {
  return (
    <div data-app="criativoao" className="flex min-h-dvh flex-col items-center bg-bg px-4 py-10 text-ink">
      <Logo app="criativoao" href={ROUTES.home} />
      <main id="conteudo" className="mt-10 w-full max-w-lg">
        <EmptyState level={1} icon={LuCompass} title="Página não encontrada" action={<LinkButton href={ROUTES.home}>Voltar ao início</LinkButton>}>
          O endereço que abriu não existe ou já não está disponível.
        </EmptyState>
      </main>
    </div>
  );
}
