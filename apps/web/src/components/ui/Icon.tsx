import type { IconType } from 'react-icons';
import { cn, tw } from '@/lib/cn';

const SIZES = { sm: tw('h-4 w-4'), md: tw('h-5 w-5'), lg: tw('h-6 w-6') } as const;
export type IconSize = keyof typeof SIZES;

/** Ícone decorativo (Lucide via react-icons): escondido dos leitores de ecrã. O significado vai sempre no texto ao lado.
 *  O tamanho é um prop (e não classes soltas) para nunca haver h-4 e h-5 em conflito. */
export function Icon({ as: Cmp, size = 'md', className }: { as: IconType; size?: IconSize; className?: string }) {
  return <Cmp aria-hidden="true" focusable="false" className={cn(SIZES[size], 'shrink-0', className)} />;
}
