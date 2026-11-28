// Rotas da aplicação web (fonte única) e utilitários de navegação segura.
export const ROUTES = {
  home: '/',
  login: '/entrar',
  register: '/registo',
  account: '/conta',
  crao: '/crao',
} as const;
export type RoutePath = (typeof ROUTES)[keyof typeof ROUTES];

/**
 * Valida o destino pós-login vindo do URL (?next=): só caminhos internos absolutos.
 * Bloqueia open-redirect: "//evil.com", "/\evil.com", "https://evil.com", "javascript:...", caracteres de controlo.
 */
export function safeNextPath(raw: string | null | undefined, fallback: string = ROUTES.home): string {
  if (!raw || raw.length > 300) return fallback;
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) return fallback;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f\\]/.test(raw)) return fallback;
  try {
    const u = new URL(raw, 'https://placeholder.invalid');
    if (u.origin !== 'https://placeholder.invalid') return fallback;
  } catch { return fallback; }
  // Não voltar a ecrãs de autenticação (loop).
  if (/^\/(entrar|registo)(\/|\?|#|$)/.test(raw)) return fallback;
  return raw;
}
