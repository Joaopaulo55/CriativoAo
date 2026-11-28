import type { Metadata } from 'next';
import { AccountContainer } from '@/components/containers';

export const metadata: Metadata = { title: 'A minha conta', robots: { index: false, follow: false } };
export default function AccountPage() { return <AccountContainer />; }
