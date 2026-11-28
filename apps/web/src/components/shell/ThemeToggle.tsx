'use client';
import { useEffect, useState } from 'react';
import { LuSunMoon } from 'react-icons/lu';
import { Icon } from '@/components/ui/Icon';
import { THEME_STORAGE_KEY, applyTheme, nextTheme, parseTheme } from '@/lib/theme';
import type { ThemePref } from '@/lib/theme';

/** Alterna claro/escuro. Ícone fixo (sem depender do estado) para o HTML do servidor coincidir com o do cliente. */
export function ThemeToggle({ className }: { className?: string }) {
  const [pref, setPref] = useState<ThemePref>('system');
  useEffect(() => { try { setPref(parseTheme(localStorage.getItem(THEME_STORAGE_KEY))); } catch { /* sem localStorage */ } }, []);
  const toggle = () => {
    const next = nextTheme(pref, window.matchMedia('(prefers-color-scheme: dark)').matches);
    setPref(next); applyTheme(document.documentElement, next);
    try { localStorage.setItem(THEME_STORAGE_KEY, next); } catch { /* ignorar */ }
  };
  return (
    <button type="button" onClick={toggle} aria-label="Alternar entre tema claro e escuro" className={['inline-flex h-11 w-11 items-center justify-center rounded-xl text-ink hover:bg-surface2', className].filter(Boolean).join(' ')}>
      <Icon as={LuSunMoon} />
    </button>
  );
}
