'use client';
import { Alert } from '@/components/ui/Feedback';
import { Button } from '@/components/ui/Button';

/** Erro inesperado de renderização: mensagem genérica (sem detalhes técnicos) e possibilidade de tentar de novo. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div data-app="criativoao" className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-4 bg-bg px-4 text-ink">
      <h1 className="text-3xl font-semibold">Algo correu mal</h1>
      <Alert tone="error">
        Ocorreu um erro inesperado. Pode tentar novamente.{error.digest ? ` Código de referência: ${error.digest}.` : ''}
      </Alert>
      <div><Button onClick={reset}>Tentar novamente</Button></div>
    </div>
  );
}
