// Cores e fontes vêm de tokens.ts (via tailwind-theme.json). A paleta por omissão do Tailwind está DESLIGADA de propósito:
// só existem as cores da identidade, por isso classes como bg-red-500 nem chegam a compilar.
const t = require('./src/styles/tailwind-theme.json');

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    colors: t.colors,
    fontFamily: t.fontFamily,
    extend: {
      borderColor: { DEFAULT: 'rgb(var(--c-border) / 1)' },
      ringColor: { DEFAULT: 'rgb(var(--c-ring) / 1)' },
      boxShadow: { card: '0 1px 2px rgb(var(--c-ink) / 0.06), 0 6px 20px rgb(var(--c-ink) / 0.07)' },
      maxWidth: { prose: '68ch' },
    },
  },
  plugins: [],
};
