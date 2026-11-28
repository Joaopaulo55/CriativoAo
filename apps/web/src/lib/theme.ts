// Preferência de tema: "system" (omissão, segue o SO) | "light" | "dark". Guardada em localStorage (só uma preferência de UI, não é dado importante).
export type ThemePref = 'system' | 'light' | 'dark';
export const THEME_STORAGE_KEY = 'criativoao-theme';

export function parseTheme(v: string | null | undefined): ThemePref { return v === 'light' || v === 'dark' ? v : 'system'; }

/** Alterna entre claro e escuro a partir do tema EFETIVO (um clique muda sempre o que o utilizador vê). */
export function nextTheme(current: ThemePref, systemPrefersDark: boolean): 'light' | 'dark' {
  const effective = current === 'system' ? (systemPrefersDark ? 'dark' : 'light') : current;
  return effective === 'dark' ? 'light' : 'dark';
}

export function applyTheme(root: { setAttribute(k: string, v: string): void; removeAttribute(k: string): void }, pref: ThemePref): void {
  if (pref === 'system') root.removeAttribute('data-theme'); else root.setAttribute('data-theme', pref);
}

/** Executado ANTES da pintura (evita o "flash" de tema errado). Sem dependências; falhas de localStorage são ignoradas. */
export const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});if(t==='light'||t==='dark'){document.documentElement.setAttribute('data-theme',t);}}catch(e){}})();`;
