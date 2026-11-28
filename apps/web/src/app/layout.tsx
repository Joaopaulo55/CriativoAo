import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '../styles/tokens.css';
import '../styles/globals.css';
import { Providers } from '@/components/Providers';
import { THEME_INIT_SCRIPT } from '@/lib/theme';

export const metadata: Metadata = {
  title: { default: 'CriativoAO', template: '%s · CriativoAO' },
  description: 'Plataforma editorial para ler, escrever e partilhar novelas e histórias seriadas em português.',
  applicationName: 'CriativoAO',
  manifest: '/manifest.webmanifest',
};
export const viewport: Viewport = {
  width: 'device-width', initialScale: 1,
  themeColor: [{ media: '(prefers-color-scheme: light)', color: '#FDFBF6' }, { media: '(prefers-color-scheme: dark)', color: '#181716' }],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-AO" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} /></head>
      <body><Providers>{children}</Providers></body>
    </html>
  );
}
