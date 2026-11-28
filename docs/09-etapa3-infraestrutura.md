# 09 — ETAPA 3: Infraestrutura (relatório)

**Estado honesto:** a lógica da infraestrutura está implementada e verificada por **95 testes automáticos (todos a passar)** e por *type-check* estrito. **Três verificações obrigatórias ainda não foram possíveis** neste ambiente (sem rede, sem PostgreSQL, sem credenciais): `npm install` real, execução do SQL num PostgreSQL, e teste de fumo do servidor completo. A etapa **não deve ser dada como fechada** até passarem (§4).

## 1. O que foi entregue

| Área | Ficheiros (`apps/api/src/…`) | O que faz |
|---|---|---|
| Configuração | `lib/config.ts` | Valida o ambiente de uma vez (lista **todos** os problemas), regras de produção (https, `sslmode`, sal forte, sem `*` em CORS), R2 "tudo ou nada", nunca mostra segredos |
| Erros | `lib/errors.ts` | Modelo de erros do contrato; erros inesperados viram 500 genérico sem vazar detalhes |
| Base de dados | `lib/db.ts` | Pool Aiven com TLS verificado (+CA), transações com ROLLBACK, descarte de ligações partidas |
| Migrações | `lib/migrator.ts`, `cli/migrate.ts` | Executor versionado: checksum, lock consultivo, 1 transação/ficheiro, recusa ficheiros alterados, deteta lacunas, `--dry-run`, ficheiros `*_optional*` opcionais, seeds idempotentes |
| Armazenamento | `lib/storage.ts` | Interface R2 (S3), chaves só por UUID validado, bucket público/privado, URL assinada; **sem credenciais = 503 em tudo, nada simulado** |
| Imagens | `lib/images.ts` | Deteção por *magic bytes*, limites de bytes/píxeis, recodifica sempre para WebP (remove EXIF/GPS e payloads), rotação EXIF, variantes por finalidade, rejeita SVG/GIF/animados |
| Segurança | `lib/tokens.ts`, `passwords.ts`, `rate-limit.ts`, `logger.ts` | Tokens opacos (só o hash na BD), cookies seguros, política de passwords, Argon2id + migração de bcrypt, limitador com memória limitada, logs com redação de segredos |
| HTTP | `http/dispatcher.ts`, `types.ts`, `routes.ts`, `express-adapter.ts` | Núcleo independente de framework: CORS, anti-CSRF, autenticação, erros; adaptador fino para Express |
| Autenticação | `modules/auth/*` | Registo (leitor/escritor, mesma conta), login, logout, logout-all, `/me`, sessões revogáveis, limites de tentativas |
| Uploads | `modules/uploads/*` | `POST /v1/uploads/images` com autorização por finalidade, limpeza do R2 se algo falhar |
| Saúde | `modules/health/*` | `/v1/health` e `/v1/health/ready` (sem expor configuração) |
| Servidor | `server.ts` | Arranque *fail-fast*, encerramento limpo (SIGTERM) |
| Fora do `src` | `test/**`, `scripts/smoke.sh`, `.env.example` | 95 testes + integração PG (por correr) + teste de fumo (por correr) |

Endpoints ativos: `GET /v1/health`, `GET /v1/health/ready`, `POST /v1/auth/register|login|logout|logout-all`, `GET /v1/me`, `POST /v1/uploads/images`. **Todo o resto do contrato (docs/05) continua por implementar** (obras, capítulos, leitura, comunidade, admin: ETAPAS 5 a 8). Email (verificação/recuperação de password) **não implementado**: sem fornecedor definido (D12).

## 2. Testes executados (resultados reais)

| Ficheiro | Testes | Cobre |
|---|---|---|
| `config.test.ts` | 9 | Defaults, fail-fast com todos os problemas, produção, R2 tudo-ou-nada, ausência de segredos nas mensagens |
| `migrator.test.ts` | 10 | Ordem, idempotência, checksum alterado, ficheiro em falta, lacuna, duplicados, rollback a meio, dry-run, opcionais, **os 6 `.sql` reais** |
| `db.test.ts` | 6 | TLS com verificação, `sslmode` removido do URL, transações e descarte de ligação |
| `storage.test.ts` | 6 | Chaves e path traversal, 503 sem R2, SDK simulado (buckets, cache, URL assinada, 404) |
| `images.test.ts` | 12 | **`sharp` real**: tipos, EXIF removido, orientação, SVG/GIF/PDF/HTML, bomba de descompressão, truncados, polyglot com `<script>`/`<?php`, WebP animado |
| `security-primitives.test.ts` | 11 | Tokens, cookies (injeção de cabeçalhos), credenciais, política de passwords, hasher, limitador, logger |
| `dispatcher.test.ts` | 10 | CORS, preflight, 401, Bearer, `optional`, CSRF, login-CSRF, 500 sem vazar, params |
| `auth.test.ts` | 15 | Serviço completo + fluxo HTTP web (cookie) e nativo (Bearer), mass assignment, limites de login/registo |
| `uploads.test.ts` | 12 | Autorização por finalidade, 404 sem revelar existência, ficheiros maus, 503 sem R2, limpeza do R2 em falha, rate limit |
| `env-example.test.ts` | 4 | O `.env.example` real é válido em desenvolvimento e inválido em produção |
| **Total** | **95 passam, 0 falham** | |

`tsc --noEmit` (strict, `noUncheckedIndexedAccess`, `erasableSyntaxOnly`): **0 erros**, e confirmei que o verificador apanha erros injetados deliberadamente. Os pacotes em falta (`pg`, `express`, …) foram verificados contra declarações mínimas, por isso para esses adaptadores o *type-check* é **mais fraco** do que será com os `@types` reais.

### Defeitos que os testes encontraram e foram corrigidos
1. `constructor(readonly env)` (propriedade de parâmetro) não é executável diretamente: passou a atribuição explícita.
2. O *parser* de cookies aceitava um cookie sem nome (`=x`): corrigido.
3. Um teste confundiu o `BEGIN` do corpo de uma função PL/pgSQL com controlo de transação (falso positivo no teste): o teste agora ignora blocos `$$…$$`.
4. `.env.example` copiado tal como estava deixava o R2 "meio configurado" e a API recusava arrancar: bloco R2 passou a vir comentado e há um teste que o impede de regredir.
5. (ETAPA 2) o patch do backend legado precisava de `trust proxy`, senão o limite de login seria global.

## 3. O que NÃO foi testado (lista completa)

| Peça | Porquê | Como ficará verificada |
|---|---|---|
| SQL das migrações e dos repositórios (`auth.repo.ts`, `uploads.repo.ts`) | Sem PostgreSQL | `test/integration/postgres.integration.test.ts` (6 testes) + `db/verify.sql` |
| Pacotes reais `pg`, `express`, `busboy`, `@aws-sdk/*`, `@node-rs/argon2`, `bcryptjs` | Sem rede | Gate §4 passos 1, 3, 4 |
| `express-adapter.ts` (multipart, parse JSON, cabeçalhos) | Sem Express | `scripts/smoke.sh` |
| R2 real (upload, URL assinada) | Sem credenciais | Gate §4 passo 5 |
| Argon2id e bcrypt reais | Só testado com bibliotecas simuladas | Gate §4 passo 4 |
| Desempenho, carga, concorrência de sessões | Fora do âmbito | ETAPA 9 |

## 4. Gate de aceitação da ETAPA 3 (para correres no teu ambiente)

1. **Instalar e tipar**
   ```bash
   npm install
   npm run typecheck
   ```
   Esperado: instala sem erros; `tsc` termina sem output. Se aparecerem erros de tipos nos adaptadores (`pg`, `express`, `busboy`, `@aws-sdk`), envia-mos: são ajustes esperados.
2. **Testes unitários**
   ```bash
   npm test
   ```
   Esperado: `# tests 95`, `# pass 95`, `# fail 0` (o ficheiro de integração aparece como ignorado).
3. **PostgreSQL local + integração** (ver `db/README.md` para o contentor)
   ```bash
   TEST_DATABASE_URL=postgres://postgres:dev@localhost:5433/criativoao_test ALLOW_DESTRUCTIVE_TESTS=yes npm test
   ```
   Esperado: `# tests 101`, `# pass 101`. Aqui é que se prova o esquema SQL (43 tabelas, 45 regras de `verify.sql`, repositórios).
4. **Arrancar a API** (com `.env` copiado de `.env.example`, `DATABASE_URL` a apontar para uma BD de desenvolvimento)
   ```bash
   npm run migrate -- up && npm run migrate -- seed
   npm run start --workspace @criativoao/api
   ```
   Esperado: linha JSON `"msg":"API iniciada"` com `"storage":"not_configured"`.
5. **Teste de fumo**
   ```bash
   bash scripts/smoke.sh
   ```
   Esperado: todas as linhas `PASS` e `TUDO OK`. Sem R2, o upload mostra `PASS upload: 503 ... nada simulado`; com R2 configurado, `201`.

Só depois de 1 a 5 passarem declaro a ETAPA 3 concluída.

## 5. Decisões e desvios em relação ao plano aprovado

| Tema | Plano (ETAPA 2) | Feito | Porquê |
|---|---|---|---|
| Gestor de pacotes | pnpm | **npm workspaces** | pnpm não está disponível aqui; npm funciona com Capacitor e Codemagic sem passos extra. Reversível |
| Validação de entradas | Zod | **Validadores manuais** (`auth.validate.ts`) | Sem rede não consigo instalar nem testar o Zod. Migrar para Zod quando houver `npm install` (retrabalho pequeno) |
| Execução | Build + Node | Node ≥ 22.18 executa TypeScript diretamente (`erasableSyntaxOnly`) | Permite testar tudo sem *build*; para produção podemos compilar com `tsc` se preferires |
| Token da sessão (web) | — | **Só no cookie**, nunca no corpo da resposta | Um XSS não consegue ler o token; só clientes nativos o recebem |
| Imagens | — | Sempre recodificadas para WebP | Remove metadados e payloads; custo: perde-se o ficheiro original |

## 6. Limitações e riscos conhecidos

1. **Limitador em memória**: perde-se ao reiniciar e não é partilhado entre instâncias. Aceitável com 1 instância; com mais, passa para a BD ou Redis.
2. **Bloqueio por conta**: 10 falhas/15 min por identificador permitem a um atacante "trancar" uma conta durante 15 min (compromisso entre travar força bruta e disponibilidade). Alternativa futura: CAPTCHA ou atraso progressivo.
3. **Contas legadas sem hash** (ou sem email) não conseguem entrar até haver fluxo de redefinição por email (pendente: D12) ou ação de um admin. Respondem 401 genérico de propósito.
4. **Autorização de upload ao nível do perfil**: um escritor pode enviar imagens de capítulo para capítulos seus mesmo que a obra esteja arquivada. Regras de estado entram com o editor (ETAPA 5).
5. **Sem *refresh* de sessão nem "lembrar dispositivo"**: sessão fixa de 30 dias com expiração por inatividade de 14.
6. **Sem proteção contra *credential stuffing* distribuído** além do limite por IP/conta.
7. Variantes de imagem (`@320`, `@1200`, `@640`) derivam do nome da chave e não estão na BD: um futuro GC de órfãos tem de as apagar com o ficheiro base.

## 7. Configuração pendente (nada disto é necessário para os testes unitários)

- **Aiven:** `DATABASE_URL` (`sslmode=require`) e CA em `DATABASE_CA_CERT_PATH`. Confirmar extensões `pg_trgm`/`unaccent` antes da migração `0006`.
- **Cloudflare R2:** `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, dois buckets distintos, `R2_PUBLIC_BASE_URL` (domínio próprio). Descomentar o bloco R2 **inteiro**.
- **Produção:** `ANON_VIEWER_HASH_SALT` (≥32 car.: `openssl rand -hex 32`), `API_BASE_URL`/`WEB_BASE_URL` em https, `SESSION_COOKIE_DOMAIN` (ex.: `.o-teu-dominio.ao`), `TRUST_PROXY_HOPS` conforme o alojamento.
- **Primeiro admin:** comando `create-admin` ainda **por implementar**; sem ele não existe admin na base nova (decisão de segurança: sem password por defeito). Entra no início da ETAPA 8, ou antes se precisares.
- **Email:** fornecedor por escolher (D12).

## 8. O que falta para a ETAPA 3 ficar completa
O §4 por correr e, se o gate revelar defeitos, as correções. Nada mais está pendente do âmbito original (PostgreSQL, migrações, backend base, R2).
