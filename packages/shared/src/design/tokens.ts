// Identidade visual: paleta e temas. FONTE ÚNICA: o CSS (tokens.css) e a config do Tailwind derivam daqui.
// Inspiração: terra, argila e luz do Atlântico/Sul de África contemporâneo — sem motivos decorativos nem estereótipos.
// CriativoAO (leitura) = terracota sobre marfim, tom editorial. CRAO (estúdio) = verde profundo sobre neutros, tom de ferramenta.

export const palette = {
  terracota: { 50: '#FBF3EE', 100: '#F5E1D5', 200: '#EBC3AA', 300: '#E0A07C', 400: '#D17F54', 500: '#BE5F34', 600: '#9F4A27', 700: '#7E3A20', 800: '#5C2B1A', 900: '#3D1D12' },
  marfim:    { 50: '#FDFBF6', 100: '#FAF6EC', 200: '#F3ECDC', 300: '#E6DCC6', 400: '#CFC2A5' },
  dourado:   { 100: '#F8EFD0', 200: '#F0E0A8', 300: '#E9D08A', 400: '#DDBB5E', 500: '#C9A13B', 600: '#A5812B', 700: '#7F6322', 800: '#5E4A1A' },
  verde:     { 50: '#EDF4F1', 100: '#D3E5DC', 200: '#A8CBBB', 300: '#78AB95', 400: '#4B8A70', 500: '#2F6E57', 600: '#235744', 700: '#1B4536', 800: '#14342A', 900: '#0E241C' },
  grafite:   { 50: '#F4F4F3', 100: '#E7E6E4', 200: '#CFCDC9', 300: '#ABA8A2', 400: '#86837C', 500: '#67645E', 600: '#4E4C47', 700: '#3A3935', 800: '#272624', 900: '#181716' },
  rubi:      { 100: '#FBE4E1', 300: '#F08A7E', 700: '#A3271B', 800: '#7A1D14', 900: '#3A1410' },
  branco: '#FFFFFF',
} as const;

const p = palette;

/** Chaves semânticas: é isto (e não a paleta) que os componentes usam. */
export const SEMANTIC_KEYS = [
  'bg', 'surface', 'surface2', 'ink', 'inkMuted', 'border', 'borderStrong', 'ring', 'link',
  'primary', 'primaryHover', 'onPrimary', 'primarySoft', 'onPrimarySoft',
  'accent', 'onAccent', 'gold', 'onGold',
  'danger', 'dangerSoft', 'onDangerSoft', 'successSoft', 'onSuccessSoft', 'warningSoft', 'onWarningSoft',
  'navBg', 'navInk', 'navInkMuted', 'navActiveBg', 'overlay',
] as const;
export type SemanticKey = (typeof SEMANTIC_KEYS)[number];
export type ThemeTokens = Record<SemanticKey, string>;
export type AppName = 'criativoao' | 'crao';
export type Mode = 'light' | 'dark';

const status = {
  light: { danger: p.rubi[700], dangerSoft: p.rubi[100], onDangerSoft: p.rubi[800], successSoft: p.verde[100], onSuccessSoft: p.verde[800], warningSoft: p.dourado[100], onWarningSoft: p.dourado[800] },
  dark:  { danger: p.rubi[300], dangerSoft: p.rubi[900], onDangerSoft: p.rubi[100], successSoft: p.verde[800], onSuccessSoft: p.verde[100], warningSoft: p.dourado[800], onWarningSoft: p.dourado[100] },
} as const;

export const themes: Record<AppName, Record<Mode, ThemeTokens>> = {
  criativoao: {
    light: {
      bg: p.marfim[50], surface: p.branco, surface2: p.marfim[100], ink: p.grafite[900], inkMuted: p.grafite[600],
      border: p.marfim[300], borderStrong: p.grafite[400], ring: p.terracota[500], link: p.terracota[700],
      primary: p.terracota[600], primaryHover: p.terracota[700], onPrimary: p.branco, primarySoft: p.terracota[50], onPrimarySoft: p.terracota[800],
      accent: p.verde[600], onAccent: p.branco, gold: p.dourado[400], onGold: p.grafite[900],
      ...status.light,
      navBg: p.marfim[50], navInk: p.grafite[900], navInkMuted: p.grafite[600], navActiveBg: p.terracota[100], overlay: p.grafite[900],
    },
    dark: {
      bg: p.grafite[900], surface: p.grafite[800], surface2: p.grafite[700], ink: p.marfim[100], inkMuted: p.grafite[200],
      border: p.grafite[700], borderStrong: p.grafite[400], ring: p.terracota[300], link: p.terracota[300],
      primary: p.terracota[400], primaryHover: p.terracota[300], onPrimary: p.grafite[900], primarySoft: p.terracota[900], onPrimarySoft: p.terracota[100],
      accent: p.verde[300], onAccent: p.grafite[900], gold: p.dourado[400], onGold: p.grafite[900],
      ...status.dark,
      navBg: p.grafite[900], navInk: p.marfim[100], navInkMuted: p.grafite[200], navActiveBg: p.terracota[900], overlay: p.grafite[900],
    },
  },
  crao: {
    light: {
      bg: p.grafite[50], surface: p.branco, surface2: p.grafite[100], ink: p.grafite[900], inkMuted: p.grafite[600],
      border: p.grafite[100], borderStrong: p.grafite[400], ring: p.verde[500], link: p.verde[700],
      primary: p.verde[600], primaryHover: p.verde[700], onPrimary: p.branco, primarySoft: p.verde[50], onPrimarySoft: p.verde[800],
      accent: p.terracota[600], onAccent: p.branco, gold: p.dourado[400], onGold: p.grafite[900],
      ...status.light,
      navBg: p.verde[800], navInk: p.marfim[100], navInkMuted: p.verde[100], navActiveBg: p.verde[700], overlay: p.grafite[900],
    },
    dark: {
      bg: p.grafite[900], surface: p.grafite[800], surface2: p.grafite[700], ink: p.grafite[50], inkMuted: p.grafite[200],
      border: p.grafite[700], borderStrong: p.grafite[400], ring: p.verde[300], link: p.verde[200],
      primary: p.verde[300], primaryHover: p.verde[200], onPrimary: p.grafite[900], primarySoft: p.verde[800], onPrimarySoft: p.verde[100],
      accent: p.terracota[400], onAccent: p.grafite[900], gold: p.dourado[400], onGold: p.grafite[900],
      ...status.dark,
      navBg: p.verde[900], navInk: p.marfim[100], navInkMuted: p.verde[200], navActiveBg: p.verde[800], overlay: p.grafite[900],
    },
  },
};

/** Pares (texto, fundo) que TÊM de cumprir o contraste mínimo. Ver design.test.ts. */
export const TEXT_PAIRS: ReadonlyArray<[SemanticKey, SemanticKey]> = [
  ['ink', 'bg'], ['ink', 'surface'], ['ink', 'surface2'], ['inkMuted', 'bg'], ['inkMuted', 'surface'], ['inkMuted', 'surface2'],
  ['onPrimary', 'primary'], ['onPrimary', 'primaryHover'], ['onPrimarySoft', 'primarySoft'], ['link', 'bg'], ['link', 'surface'],
  ['onAccent', 'accent'], ['onGold', 'gold'], ['danger', 'bg'], ['danger', 'surface'], ['onDangerSoft', 'dangerSoft'],
  ['onSuccessSoft', 'successSoft'], ['onWarningSoft', 'warningSoft'],
  ['navInk', 'navBg'], ['navInkMuted', 'navBg'], ['navInk', 'navActiveBg'], ['navInkMuted', 'navActiveBg'],
];
export const UI_PAIRS: ReadonlyArray<[SemanticKey, SemanticKey]> = [
  ['borderStrong', 'bg'], ['borderStrong', 'surface'], ['ring', 'bg'], ['ring', 'surface'], ['primary', 'bg'],
];

export const fonts = {
  // Pilhas de sistema: zero descarregamentos, arranque rápido em redes móveis. (Fontes próprias podem entrar depois.)
  display: '"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, "Times New Roman", serif',
  serif: '"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, "Times New Roman", serif',
  sans: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif',
} as const;
