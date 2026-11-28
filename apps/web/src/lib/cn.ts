/** Junta classes ignorando valores vazios. */
export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}
/** Marca strings de classes Tailwind (para o teste que verifica que TODAS compilam). Identidade em runtime. */
export const tw = (s: string): string => s;
