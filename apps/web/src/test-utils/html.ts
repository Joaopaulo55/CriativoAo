// Mini-parser de HTML para testes: lê o HTML ESTÁTICO gerado por react-dom/server (bem formado, elementos fechados).
export interface HNode { tag: string; attrs: Record<string, string>; children: Array<HNode | string>; parent: HNode | null }
const VOID = new Set(['input', 'img', 'br', 'hr', 'meta', 'link', 'area', 'base', 'col', 'embed', 'source', 'track', 'wbr']);
const TOKEN = /<!--[\s\S]*?-->|<\/([a-zA-Z][\w:-]*)\s*>|<([a-zA-Z][\w:-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|([^<]+)/g;
const ATTR = /([^\s=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
const decode = (s: string) => s.replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

export function parseHtml(html: string): HNode {
  const root: HNode = { tag: '#root', attrs: {}, children: [], parent: null };
  let cur = root;
  for (const m of html.matchAll(TOKEN)) {
    if (m[1]) { // fecho
      let n: HNode | null = cur;
      while (n && n.tag !== m[1].toLowerCase()) n = n.parent;
      if (!n) throw new Error(`fecho </${m[1]}> sem abertura`);
      cur = n.parent ?? root;
    } else if (m[2]) { // abertura
      const attrs: Record<string, string> = {};
      for (const a of (m[3] ?? '').matchAll(ATTR)) attrs[a[1]!.toLowerCase()] = decode(a[2] ?? a[3] ?? a[4] ?? '');
      const node: HNode = { tag: m[2].toLowerCase(), attrs, children: [], parent: cur };
      cur.children.push(node);
      if (!VOID.has(node.tag) && m[4] !== '/') cur = node;
    } else if (m[5] !== undefined) cur.children.push(decode(m[5]));
  }
  if (cur !== root) throw new Error(`elemento <${cur.tag}> por fechar`);
  return root;
}
export function* walk(n: HNode): Generator<HNode> { yield n; for (const c of n.children) if (typeof c !== 'string') yield* walk(c); }
export const classesOf = (n: HNode): string[] => (n.attrs['class'] ?? '').split(/\s+/).filter(Boolean);
export const textOf = (n: HNode): string => n.children.map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
export const directText = (n: HNode): string => n.children.filter((c): c is string => typeof c === 'string').join('').trim();
export function ancestors(n: HNode): HNode[] { const out: HNode[] = []; for (let p: HNode | null = n; p && p.tag !== '#root'; p = p.parent) out.push(p); return out; }
export const find = (root: HNode, pred: (n: HNode) => boolean): HNode[] => [...walk(root)].filter(pred);
