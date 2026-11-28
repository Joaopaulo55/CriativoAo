// Uso: npm run preview --workspace @criativoao/web   ->   apps/web/preview/index.html
import { fileURLToPath } from 'node:url';
import { buildPreview } from './preview-lib';

const web = fileURLToPath(new URL('..', import.meta.url));
const r = await buildPreview(`${web}preview`, web.replace(/\/$/, ''));
console.log(`pré-visualização: ${r.files.length} páginas + index.html em apps/web/preview/`);
