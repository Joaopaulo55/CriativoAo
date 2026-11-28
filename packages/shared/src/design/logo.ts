// Geometria ÚNICA do logótipo: usada pelo componente <LogoMark> e pelo gerador de ícones da PWA/Capacitor (sem duplicar desenhos).
// CriativoAO: livro aberto com um sol dourado (leitura). CRAO: aparo de caneta (escrita). Formas simples, sem motivos decorativos.
import { palette as p } from './tokens.ts';
import type { AppName } from './tokens.ts';

export interface Shape { tag: 'rect' | 'path' | 'circle'; attrs: Record<string, string | number> }
export const logoBackground = (app: AppName): string => (app === 'criativoao' ? p.terracota[600] : p.verde[700]);

/** Formas do desenho (sem o fundo). Coordenadas num quadrado 64×64. */
export function logoGlyph(app: AppName): Shape[] {
  const bg = logoBackground(app);
  return app === 'criativoao'
    ? [
        { tag: 'path', attrs: { d: 'M32 20c-6-4-14-4-20-2v28c6-2 14-2 20 2 6-4 14-4 20-2V18c-6-2-14-2-20 2z', fill: p.marfim[100] } },
        { tag: 'path', attrs: { d: 'M32 20v28', stroke: bg, 'stroke-width': 2.5, fill: 'none' } },
        { tag: 'circle', attrs: { cx: 47, cy: 15, r: 5, fill: p.dourado[400] } },
      ]
    : [
        { tag: 'path', attrs: { d: 'M32 11l12 24-12 18-12-18z', fill: p.marfim[100] } },
        { tag: 'path', attrs: { d: 'M32 24v14', stroke: bg, 'stroke-width': 2.5, 'stroke-linecap': 'round', fill: 'none' } },
        { tag: 'circle', attrs: { cx: 32, cy: 41, r: 2.6, fill: bg } },
        { tag: 'circle', attrs: { cx: 47, cy: 15, r: 4.5, fill: p.dourado[400] } },
      ];
}
export function logoShapes(app: AppName): Shape[] {
  return [{ tag: 'rect', attrs: { width: 64, height: 64, rx: 16, fill: logoBackground(app) } }, ...logoGlyph(app)];
}

const attrString = (a: Shape['attrs']) => Object.entries(a).map(([k, v]) => `${k}="${v}"`).join(' ');
const shapeString = (s: Shape) => `<${s.tag} ${attrString(s.attrs)}/>`;

/**
 * SVG autónomo. `maskable`: fundo sem cantos arredondados a sangrar até à borda e desenho reduzido (zona segura de 80%),
 * como exigem os ícones "maskable" do Android (o sistema aplica a sua própria máscara).
 */
export function logoSvg(app: AppName, opts: { maskable?: boolean } = {}): string {
  const bg = logoBackground(app);
  const body = opts.maskable
    ? `<rect width="64" height="64" fill="${bg}"/><g transform="translate(32 32) scale(0.62) translate(-32 -32)">${logoGlyph(app).map(shapeString).join('')}</g>`
    : logoShapes(app).map(shapeString).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${body}</svg>`;
}
