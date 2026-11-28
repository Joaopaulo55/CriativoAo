import type { MeDto } from '@criativoao/shared';
import { Alert } from '@/components/ui/Feedback';
import { Badge, Card, PageHeader } from '@/components/ui/Display';
import { roleLabel } from './AccountView';

export const firstName = (displayName: string): string => displayName.trim().split(/\s+/)[0] ?? displayName;

export function CraoDashboardView({ user }: { user: MeDto }) {
  return (
    <div className="space-y-6">
      <PageHeader title={`Olá, ${firstName(user.displayName)}`} lead="Bem-vindo ao CRAO, o seu estúdio de escrita." />
      <Alert tone="info" title="O estúdio está em construção">
        A criação de obras, o editor de capítulos e a publicação serão disponibilizados nas próximas versões. Quando estiverem prontos, aparecem aqui.
      </Alert>
      <Card as="section">
        <h2 className="mb-4 text-xl font-semibold">A sua conta de escritor</h2>
        <dl className="grid gap-4 sm:grid-cols-2">
          <div><dt className="text-sm font-medium text-ink-muted">Nome</dt><dd className="mt-0.5">{user.displayName}</dd></div>
          <div><dt className="text-sm font-medium text-ink-muted">Utilizador</dt><dd className="mt-0.5">@{user.username}</dd></div>
          <div><dt className="text-sm font-medium text-ink-muted">Tipo de conta</dt><dd className="mt-1 flex flex-wrap gap-2">{user.roles.map((r) => <Badge key={r} tone={r === 'author' ? 'gold' : 'primary'}>{roleLabel(r)}</Badge>)}</dd></div>
        </dl>
      </Card>
    </div>
  );
}
