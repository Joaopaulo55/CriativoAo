# CriativoAO + CRAO

Plataforma editorial digital: **CriativoAO** (leitura) e **CRAO** (estúdio de escrita), sobre a mesma conta, base de dados e API.

**Estado: ETAPA 3 (infraestrutura) implementada e testada em unidades; integração real por verificar.** Ver `docs/09-etapa3-infraestrutura.md`.

| Funciona e está testado (95 testes) | Escrito mas NÃO executado | Ainda não existe |
|---|---|---|
| Configuração, migrações (lógica), imagens, tokens/cookies, passwords (política), rate limit, logs, dispatcher HTTP (CORS/CSRF/auth), autenticação e uploads (serviços + fluxos HTTP com repositórios simulados) | SQL (`db/`, repositórios), adaptador Express, `pg`/R2/argon2 reais, `scripts/smoke.sh`, testes de integração PostgreSQL | Frontend, editor, obras/capítulos, leitura, comunidade, admin, email, pagamentos, mobile |

## Começar
```bash
npm install
cp .env.example .env          # preencher DATABASE_URL, etc.
npm run typecheck && npm test # esperado: 95 testes a passar
npm run migrate -- up && npm run migrate -- seed
npm run start --workspace @criativoao/api
bash scripts/smoke.sh         # com a API a correr
```
Passos completos e resultados esperados: `docs/09-etapa3-infraestrutura.md` §4.

## Estrutura
`apps/api` (Express + TypeScript) · `db/` (migrações, seeds, `verify.sql`) · `docs/` (arquitetura, contrato, segurança, migração) · `legacy-tools/` e `legacy-archive/` (backend/site antigos) · `scripts/` · `.env.example`.
`apps/web` e `packages/shared` serão criados nas ETAPAS 4+.

**Segredos:** nunca no Git. `.env` está no `.gitignore`. O `.env.example` só tem marcadores.

## Estado da ETAPA 4 (identidade e interfaces)
Identidade visual (CriativoAO terracota, CRAO verde profundo), componentes acessíveis, ecrãs de entrada/registo (leitor ou escritor), conta, painel do estúdio e navegação mobile-first estão escritos e verificados por testes automáticos **sem executar o Next.js** (ver `docs/10-etapa4-identidade-e-interfaces.md`).
Para ver já os ecrãs: abra `apps/web/preview/index.html` no browser (pré-visualização estática, dados de exemplo).
