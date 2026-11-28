import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { CraoFrame } from '@/components/containers';

export const metadata: Metadata = { title: { default: 'CRAO · Estúdio', template: '%s · CRAO' }, robots: { index: false, follow: false } };
export default function CraoLayout({ children }: { children: ReactNode }) { return <CraoFrame>{children}</CraoFrame>; }
