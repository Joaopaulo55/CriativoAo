#!/usr/bin/env node
/**
 * export-legacy-from-api.mjs  —  BACKUP SOMENTE-LEITURA do backend legado (CraoB).
 *
 * O que faz: autentica-se com uma conta admin e faz GET a /api/status, /api/users,
 * /api/obras, /api/obras/public e /api/activities. Grava JSON + manifesto SHA-256
 * numa pasta nova. NÃO escreve nada no servidor (o único POST é /api/login).
 *
 * Requisitos: Node >= 18 (fetch nativo). Sem dependências.
 *
 * Uso (a password NUNCA vai na linha de comandos, para não ficar no histórico da shell):
 *   LEGACY_API_URL="https://craob.onrender.com/api" \
 *   LEGACY_USER="admin" \
 *   LEGACY_PASS="..." \
 *   node export-legacy-from-api.mjs [pasta-de-saida]
 *
 * LIMITAÇÕES CONHECIDAS DA API LEGADA (não são deste script):
 *  - GET /api/users remove o campo password -> os hashes NÃO são exportáveis por aqui.
 *  - GET /api/activities devolve apenas as 10 entradas MAIS ANTIGAS (slice(0,10).reverse()).
 *  - Imagens carregadas pelo CRAO ficam no GitHub (raw.githubusercontent.com), não no servidor.
 */
import { mkdir, writeFile, access } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';

const BASE = (process.env.LEGACY_API_URL || '').replace(/\/+$/, '');
const USER = process.env.LEGACY_USER;
const PASS = process.env.LEGACY_PASS;
if (!BASE || !USER || !PASS) {
  console.error('Faltam variáveis: LEGACY_API_URL, LEGACY_USER, LEGACY_PASS');
  process.exit(2);
}
if (!/^https?:\/\//.test(BASE)) {
  console.error('LEGACY_API_URL deve começar por http(s)://');
  process.exit(2);
}

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const outDir = path.resolve(process.argv[2] || `backup-legacy-${stamp}`);
let exists = true;
try { await access(outDir); } catch { exists = false; }
if (exists) {
  console.error(`A pasta já existe, não vou sobrescrever: ${outDir}`);
  process.exit(2);
}

const sha256 = (s) => createHash('sha256').update(s).digest('hex');
const manifest = { exported_at: new Date().toISOString(), source: BASE, files: {}, notes: [], errors: [] };

async function getJson(endpoint, token) {
  const res = await fetch(`${BASE}${endpoint}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  const text = await res.text();
  let body;
  try { body = JSON.parse(text); } catch { body = null; }
  if (!res.ok || body === null) {
    throw new Error(`${endpoint} -> HTTP ${res.status}${body && body.error ? ` (${body.error})` : ''}`);
  }
  return { text, body };
}

await mkdir(outDir, { recursive: true });

// 1) Estado do serviço (pode demorar ~30-60 s se o serviço estiver "a dormir")
try { await getJson('/status'); } catch (e) {
  console.error(`Serviço inacessível: ${e.message}`);
  process.exit(1);
}

// 2) Login (única operação não-GET; não altera dados)
const loginRes = await fetch(`${BASE}/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ username: USER, password: PASS }),
});
const loginBody = await loginRes.json().catch(() => ({}));
if (!loginRes.ok || !loginBody.token) {
  console.error(`Login falhou (HTTP ${loginRes.status}).`);
  process.exit(1);
}
const token = loginBody.token;
if (!loginBody.user || loginBody.user.role !== 'admin') {
  console.error('Esta conta não é admin: /api/users e /api/obras (todas) exigem admin. Abortado.');
  process.exit(1);
}

// 3) Exportações
const targets = [
  ['users.json', '/users', true],
  ['obras.json', '/obras', true],
  ['obras-public.json', '/obras/public', false],
  ['activities-10-oldest.json', '/activities', true],
];
for (const [file, endpoint, auth] of targets) {
  try {
    const { body } = await getJson(endpoint, auth ? token : null);
    const data = Array.isArray(body && body.data) ? body.data : body;
    const pretty = JSON.stringify(data, null, 2);
    await writeFile(path.join(outDir, file), pretty, { mode: 0o600 });
    manifest.files[file] = { endpoint, records: Array.isArray(data) ? data.length : null, sha256: sha256(pretty) };
    console.log(`OK  ${file}  (${Array.isArray(data) ? data.length : '?'} registos)`);
  } catch (e) {
    manifest.errors.push({ file, message: e.message });
    console.error(`ERRO ${file}: ${e.message}`);
  }
}

manifest.notes.push(
  'Hashes de password NAO exportados (a API remove-os). Para os obter e preciso de ler data/users.json no disco do servidor.',
  'activities contem so as 10 entradas mais antigas (comportamento da API legada).',
  'Capitulos: ver obras.json (campo capitulos). Imagens enviadas via CRAO estao no repositorio GitHub, nao aqui.'
);
await writeFile(path.join(outDir, 'MANIFEST.json'), JSON.stringify(manifest, null, 2), { mode: 0o600 });
console.log(`\nBackup em: ${outDir}`);
console.log('Os ficheiros contêm dados pessoais: guarda-os fora do Git (ex.: cofre cifrado).');
process.exit(manifest.errors.length ? 3 : 0);
