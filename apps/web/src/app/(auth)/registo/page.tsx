import type { Metadata } from 'next';
import { Suspense } from 'react';
import { RegisterContainer } from '@/components/containers';
import { Skeleton } from '@/components/ui/Feedback';

export const metadata: Metadata = { title: 'Criar conta', robots: { index: false, follow: false } };
export default function RegisterPage() {
  return (
    <>
      <h1 className="mb-1 text-3xl font-semibold">Criar conta</h1>
      <p className="mb-6 text-ink-muted">Uma só conta para ler e, se quiser, escrever.</p>
      <Suspense fallback={<div className="space-y-4"><Skeleton className="h-24" /><Skeleton className="h-11" /><Skeleton className="h-11" /><Skeleton className="h-11" /></div>}><RegisterContainer /></Suspense>
    </>
  );
}
