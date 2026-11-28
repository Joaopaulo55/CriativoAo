'use client';
import { useState } from 'react';
import { LuLayoutDashboard, LuLogOut } from 'react-icons/lu';
import { ROUTES } from '@criativoao/shared';
import type { MeDto } from '@criativoao/shared';
import { Alert } from '@/components/ui/Feedback';
import { Avatar, Badge, Card, PageHeader } from '@/components/ui/Display';
import { Button, LinkButton } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';

export const ROLE_LABELS: Record<string, string> = { reader: 'Leitor', author: 'Escritor', moderator: 'Moderador', admin: 'Administrador' };
export const roleLabel = (r: string): string => ROLE_LABELS[r] ?? r;

/** Botões de sessão. "Terminar em todos os dispositivos" pede confirmação (ação com efeito alargado). */
export function SessionActions({ onLogout, onLogoutAll, busy, error }: { onLogout: () => void; onLogoutAll: () => void; busy: boolean; error?: string | undefined }) {
  const [confirmAll, setConfirmAll] = useState(false);
  return (
    <div className="space-y-4">
      {error ? <Alert tone="error" title="Não foi possível terminar a sessão">{error}</Alert> : null}
      <div className="flex flex-wrap gap-3">
        <Button variant="secondary" onClick={onLogout} loading={busy && !confirmAll} loadingLabel="A terminar sessão"><Icon as={LuLogOut} size="sm" />Terminar sessão</Button>
        {!confirmAll ? <Button variant="ghost" onClick={() => setConfirmAll(true)} disabled={busy}>Terminar sessão em todos os dispositivos</Button> : null}
      </div>
      {confirmAll ? (
        <Alert tone="warning" title="Terminar a sessão em todos os dispositivos?">
          <p>Será desligado em todos os dispositivos, incluindo este. Terá de iniciar sessão novamente.</p>
          <div className="mt-3 flex flex-wrap gap-3">
            <Button variant="danger" onClick={onLogoutAll} loading={busy} loadingLabel="A terminar sessões">Sim, terminar tudo</Button>
            <Button variant="secondary" onClick={() => setConfirmAll(false)} disabled={busy}>Cancelar</Button>
          </div>
        </Alert>
      ) : null}
    </div>
  );
}

export function AccountView({ user, onLogout, onLogoutAll, busy, error }: { user: MeDto; onLogout: () => void; onLogoutAll: () => void; busy: boolean; error?: string | undefined }) {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title="A minha conta" />
      <Card as="section">
        <div className="flex items-center gap-4">
          <Avatar name={user.displayName} size="lg" />
          <div className="min-w-0">
            <h2 className="truncate text-2xl font-semibold">{user.displayName}</h2>
            <p className="text-ink-muted">@{user.username}</p>
          </div>
        </div>
        <dl className="mt-6 grid gap-4 sm:grid-cols-2">
          <div><dt className="text-sm font-medium text-ink-muted">Email</dt><dd className="mt-0.5 break-words">{user.email ?? 'Não definido'}</dd></div>
          <div><dt className="text-sm font-medium text-ink-muted">Tipo de conta</dt><dd className="mt-1 flex flex-wrap gap-2">{user.roles.map((r) => <Badge key={r} tone={r === 'author' ? 'gold' : 'primary'}>{roleLabel(r)}</Badge>)}</dd></div>
        </dl>
        {user.capabilities.canUseCrao ? <div className="mt-6"><LinkButton href={ROUTES.crao}><Icon as={LuLayoutDashboard} size="sm" />Abrir o estúdio CRAO</LinkButton></div> : null}
      </Card>
      <Card as="section">
        <h2 className="mb-4 text-xl font-semibold">Sessão</h2>
        <SessionActions onLogout={onLogout} onLogoutAll={onLogoutAll} busy={busy} error={error} />
      </Card>
    </div>
  );
}
