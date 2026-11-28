import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoginContainer } from '@/components/containers';
import { Skeleton } from '@/components/ui/Feedback';

export const metadata: Metadata = { title: 'Entrar', robots: { index: false, follow: false } };
export default function LoginPage() {
  return (
    <>
      <h1 className="mb-1 text-3xl font-semibold">Entrar</h1>
      <p className="mb-6 text-ink-muted">Bem-vindo de volta ao CriativoAO.</p>
      <Suspense fallback={<div className="space-y-4"><Skeleton className="h-11" /><Skeleton className="h-11" /><Skeleton className="h-11" /></div>}><LoginContainer /></Suspense>
    </>
  );
}
