import { notFound } from 'next/navigation';
import { StyleGuide } from '@/components/StyleGuide';

export const metadata = { title: 'Guia de estilo (desenvolvimento)', robots: { index: false, follow: false } };
/** Só existe em desenvolvimento: em produção devolve 404. Serve para rever a identidade visual, os temas e os componentes. */
export default function DesignPage() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <StyleGuide />;
}
