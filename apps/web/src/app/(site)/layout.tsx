import type { ReactNode } from 'react';
import { SiteFrame } from '@/components/containers';

export default function SiteLayout({ children }: { children: ReactNode }) { return <SiteFrame>{children}</SiteFrame>; }
