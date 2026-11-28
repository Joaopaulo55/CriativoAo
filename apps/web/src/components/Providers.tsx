'use client';
import NextLink from 'next/link';
import type { ReactNode } from 'react';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { LinkProvider } from '@/components/ui/Link';
import type { LinkComponent } from '@/components/ui/Link';
import { getApi } from '@/lib/api';

const NextAppLink: LinkComponent = ({ href, children, ...rest }) => <NextLink href={href} {...rest}>{children}</NextLink>;

export function Providers({ children }: { children: ReactNode }) {
  return <LinkProvider component={NextAppLink}><AuthProvider api={getApi()}>{children}</AuthProvider></LinkProvider>;
}
