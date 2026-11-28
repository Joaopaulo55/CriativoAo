import type { ReactNode } from 'react';
import { Logo } from '@/components/ui/Logo';
import { ThemeToggle } from '@/components/shell/ThemeToggle';
import { SkipLink } from '@/components/shell/Nav';

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div data-app="criativoao" className="flex min-h-dvh flex-col items-center bg-bg px-4 py-6 text-ink sm:py-10">
      <SkipLink />
      <div className="flex w-full max-w-lg items-center justify-between"><Logo app="criativoao" href="/" /><ThemeToggle /></div>
      <main id="conteudo" tabIndex={-1} className="mt-6 w-full max-w-lg rounded-2xl border border-border bg-surface p-6 shadow-card sm:p-8">{children}</main>
    </div>
  );
}
