# 02 — Arquitetura e decisões

Estado: **proposta para aprovação**. Nada disto está implementado. Cada decisão tem um código `D#`; as que precisam da tua resposta estão no fim (§9).

## 1. Princípios

1. **Uma só fonte de verdade**: a API. Nenhuma regra de permissão vive no frontend nem em ficheiros estáticos.
2. **Uma conta, dois espaços**: CriativoAO e CRAO são duas áreas da mesma aplicação, sobre os mesmos dados e a mesma sessão.
3. **Conteúdo de capítulos nunca é público por defeito**: é servido pela API depois de verificar o acesso.
4. **Preparar ≠ implementar**: pagamentos, notificações push, leitores de mangá/webtoon ficam só como estrutura, claramente marcados.
5. **Sem dependências sem justificação.**

## 2. Visão geral

```
 Browser (Next.js)            App Android/iOS (Capacitor)
        |  cookie httpOnly           |  Authorization: Bearer (armazenamento seguro)
        +-------------+--------------+
                      v
              API  (Node + Express + TypeScript)  ── jobs (agendamento, rankings, limpeza)
                |                      |
                v                      v
      Aiven PostgreSQL        Cloudflare R2  (bucket público: capas/banners/avatares)
                                                (bucket privado: imagens de capítulos, URL assinada)
```

## 3. Avaliação pedida: API Express separada vs só Next.js

O ponto decisivo vem do móvel. O Capacitor **copia uma pasta de ficheiros estáticos para dentro da app e nunca corre Node**: SSR, rotas de API, middleware e server actions do Next.js não existem dentro da app; a lógica tem de estar num backend alojado e ser chamada por HTTPS. A documentação/comunidade do Capacitor indica ainda que `server.url` (carregar o site remoto dentro da app) é pensado para desenvolvimento, não para produção. Fontes consultadas: discussão #8627 do repositório do Capacitor e guias de "static export" do Next.js (comunidade, não documentação oficial da Apple/Google, por isso a política das lojas fica por confirmar na ETAPA 10).

Logo, **qualquer cenário móvel precisa de uma API HTTP acessível por clientes externos**. A pergunta real é se essa API vive dentro do Next.js ou num serviço próprio.

| Critério | **A. Express separado + Next.js (recomendado)** | **B. Só Next.js (route handlers)** | **C. SPA (Vite) + Express** |
|---|---|---|---|
| Nº de serviços a alojar | 2 (API + web) | 1 | 2 (API + ficheiros estáticos) |
| Capacitor | Bom: a mesma API serve web e app | Funciona, mas a app depende de um servidor Next (já não pode ser "só estático"); cookies cross-origin exigem trabalho extra | Melhor: SPA empacota sem fricção |
| SEO das obras (catálogo, páginas públicas) | Bom (SSR) | Bom (SSR) | Fraco sem SSR |
| Jobs (publicação agendada, rankings, limpeza de órfãos) | Processo da API (ou worker) | Exige cron externo do alojamento | Processo da API |
| Fronteira de segurança dos capítulos bloqueados | Uma só (a API) | Mistura-se com rotas de UI | Uma só |
| Custo | + um serviço sempre ligado | Menor | Menor que A (estáticos são baratos) |
| Risco de bloqueio ao fornecedor | Baixo | Médio (Next serverless depende do fornecedor) | Baixo |
| Reutilização para app nativa | Total | Parcial | Total |

**Recomendação: A**, com um único serviço de API (monólito modular, não microserviços). Razões: (1) a API é obrigatória para o Capacitor de qualquer forma; (2) os jobs precisam de um processo sempre ligado; (3) centraliza a verificação de acesso a capítulos; (4) mantém o Next.js como camada de interface e SEO, o que também **preserva a opção de exportação estática** para a app.

**Regras que tornam A compatível com Capacitor (a respeitar sempre):**
- Next.js só faz *apresentação*: sem server actions e sem route handlers com lógica de negócio. Todos os dados vêm de um cliente HTTP único (`packages/shared` + `apps/web/lib/api-client`).
- Páginas públicas (catálogo, obra, perfil) usam SSR/ISR no site web; a app móvel usa a mesma UI com carregamento no cliente.
- **Risco real a validar cedo:** uma build `output: 'export'` exige tratar rotas dinâmicas (`/obra/[slug]`) sem servidor. Proponho um **spike curto na ETAPA 4** (build estática + abrir no emulador) antes de construir mais ecrãs. Se falhar, o plano B é C para a casca móvel, reutilizando componentes de `packages/ui`.

**Se o custo for a prioridade nº 1**, a alternativa honesta é **B**: menos serviços, mas aceitando cron externo, cookies/bearer duplicados e menos separação de responsabilidades. Não o recomendo porque os custos escondem-se mais tarde (mobile, jobs).

**Express vs outro framework:** mantenho Express 5 + TypeScript + Zod por familiaridade e pedido teu; Fastify seria tecnicamente válido, mas não traz ganho que justifique trocar. Confirmar versão ao instalar.

### Custos e alojamento (qualitativo; valores a confirmar por ti nos sites oficiais)
- **API:** tem de estar sempre ligada (jobs de agendamento). O plano gratuito do Render adormece após ~15 min sem pedidos e não tem disco persistente; uma API de produção deve estar num plano pago ou noutro fornecedor. Como os dados ficam no PostgreSQL, **a API deixa de precisar de disco**.
- **Web (Next.js):** vários fornecedores têm escalão gratuito, mas costumam restringir uso comercial: **confirma os termos antes de monetizar**.
- **Aiven PostgreSQL:** existe plano gratuito/de entrada; confirmar limites, backups e política de inatividade.
- **Cloudflare R2:** armazenamento com escalão gratuito e sem taxas de saída de dados (confirmar condições atuais).
- **Lojas:** Apple Developer Program (anual) e Google Play (taxa única); confirmar valores atuais.
- **Email transacional:** fornecedor por escolher (D12).

## 4. Autenticação e sessões (D3)

- **Sessões opacas guardadas na base de dados**, não JWT. Motivo: revogação imediata (logout real, suspensão de conta, "terminar todas as sessões"), algo que o backend legado não consegue (JWT de 24 h sem lista de revogação).
- Token = 32 bytes aleatórios (CSPRNG); na BD guarda-se só o **SHA-256** (`sessions.token_hash`). Um dump da BD não dá sessões utilizáveis.
- **Web:** cookie `httpOnly; Secure; SameSite=Lax`, domínio partilhado entre `www.` e `api.` (mesmo *site*). **Nativo:** o mesmo token em `Authorization: Bearer`, guardado em armazenamento seguro do SO (não em `localStorage`).
- **CSRF** (só para pedidos com cookie): `SameSite=Lax` + verificação do cabeçalho `Origin` contra lista permitida + cabeçalho personalizado obrigatório em métodos não seguros. Pedidos Bearer não precisam.
- **Passwords:** Argon2id (parâmetros em `.env.example`, a calibrar no servidor real). Hashes bcrypt importados do legado são aceites e **reescritos para Argon2id no 1.º login**.
- **Registo:** escolha *Leitor* ou *Escritor*. Escritor = linha em `author_profiles` + papéis `reader` e `author`; o mesmo utilizador acede ao CRAO e ao CriativoAO. Sem contas duplicadas.
- **Email:** verificação e recuperação usam `auth_tokens` (uso único, expiram, guardados como hash). **Sem fornecedor de email configurado, esses endpoints respondem 503 em vez de fingir que enviaram** (regra 19 do enunciado). Resposta de "recuperar password" idêntica exista ou não o email (não revela contas).
- **Rate limiting:** login por IP e por username; registo; comentários; uploads (valores em `.env.example`). Em memória na v1 com uma instância; se escalar horizontalmente, passa a tabela/Redis (decisão futura).
- **Papéis e permissões:** RBAC em tabelas (`roles`, `permissions`) para admin/moderador + regras de propriedade em código (autor da obra). Detalhe em `04-controlo-de-acesso.md`.

## 5. Segurança (resumo; matriz completa na ETAPA 9)

| Ameaça | Mitigação desenhada |
|---|---|
| SQL injection | Consultas parametrizadas sempre; query builder tipado; nunca concatenar SQL |
| XSS no conteúdo | **Não se guarda HTML.** O capítulo é JSON validado contra um esquema com lista branca de nós/marcas; o HTML é gerado no servidor a partir desse JSON. Links só `http(s)`/`mailto`, com `rel="noopener nofollow ugc"`. Comentários em texto simples |
| XSS geral | CSP restritiva, sem `eval`, escape por defeito do React |
| Upload malicioso | Validação por *magic bytes*, recodificação com biblioteca de imagem (remove metadados e *payloads*), limites de bytes e de pixels, SVG proibido (também no `CHECK` da BD) |
| Acesso a capítulos pagos | Verificação no backend por pedido; imagens privadas só por URL assinada emitida depois da verificação; respostas `Cache-Control: private, no-store` |
| Enumeração/abuso | Rate limit; IDs UUID; respostas de erro neutras |
| Segredos | Só em variáveis de ambiente do servidor/CI; `.env` no `.gitignore`; análise de segredos no CI (a decidir) |
| Auditoria | `admin_logs` append-only; concessões de acesso exigem autor e motivo (`CHECK` na BD) |
| Moderador/admin comprometido | Permissões granulares; ações críticas registadas; 2FA para admin (recomendado, fora da v1 — D13) |

## 6. Jobs
Publicação agendada (`chapters.status='scheduled'` e `publish_at <= now()`), recálculo de rankings, reconciliação de contadores, limpeza de sessões/tokens expirados, limpeza de ficheiros órfãos, retenção de `chapter_view_events`. Todos idempotentes e seguros com várias instâncias (`SELECT ... FOR UPDATE SKIP LOCKED`). **Exigem processo sempre ligado**: num plano que adormece, a publicação agendada atrasa até ao próximo pedido.

## 7. Estrutura de pastas proposta

```
criativoao/                      (monorepo, npm workspaces)
├─ apps/
│  ├─ api/                       Express + TS
│  │  ├─ src/modules/            auth · users · profiles · works · chapters · reader ·
│  │  │                          community · access · admin · uploads · rankings · jobs
│  │  ├─ src/http/               middleware (auth, csrf, rate-limit, erros), validação
│  │  ├─ src/lib/                db, storage (R2), email, logger, config (valida .env)
│  │  ├─ src/cli/                create-admin, import-munh, migrate
│  │  └─ test/                   unitários + integração (PostgreSQL real)
│  └─ web/                       Next.js + TS + Tailwind
│     ├─ app/(criativoao)/       leitura: início, descobrir, obra, leitor, perfil, biblioteca
│     ├─ app/crao/               estúdio: dashboard, obras, editor, calendário, estatísticas
│     ├─ app/admin/              painel administrativo (área separada, guardas próprias)
│     ├─ components/ · lib/api-client · styles/tokens
│     └─ capacitor/              config nativa (ETAPA 10)
├─ packages/
│  ├─ shared/                    esquemas Zod, tipos, esquema do documento do editor, constantes
│  └─ ui/                        tokens e componentes partilhados (se justificar sair de apps/web)
├─ db/                           migrations · seeds · verify.sql
├─ legacy-archive/               manifesto MUNH + originais (verificados por SHA-256)
├─ legacy-tools/                 exportação do legado, patch, testes
├─ docs/
└─ .env.example
```
Sem pasta `functions/`, sem `public/uploads`: **nenhum ficheiro de utilizador vive no disco do servidor**.

## 8. Escolhas técnicas e justificação

| Tema | Escolha | Porquê / alternativa |
|---|---|---|
| Linguagem | TypeScript em tudo | Tipos partilhados API↔web (`packages/shared`) |
| Validação | Zod nas fronteiras (entrada HTTP, `.env`, documento do editor) | Um esquema serve validação, tipos e documentação OpenAPI |
| Acesso a dados | `pg` + query builder tipado (Kysely) sobre **SQL escrito à mão** | Controlo total de índices/constraints; evita ORM pesado. Alternativa: Drizzle |
| Migrações (D6) | Os `.sql` + executor próprio (`apps/api/src/lib/migrator.ts`, **implementado e testado na ETAPA 3**): tabela `schema_migrations` com checksum, lock consultivo, 1 transação por ficheiro, deteção de ficheiros alterados e de lacunas | Sem DSL extra; reversões por migração nova |
| Editor | TipTap (ProseMirror), **JSON como fonte de verdade** | Imagens são nós com `assetId` → posição preservada; HTML nunca persistido |
| Autosave | Escrita em `chapter_content(state='draft')` com `revision` (concorrência otimista) + cópia local temporária só como rede de segurança | Impede perda em falha de rede; **não** substitui a BD |
| Estilos | Tailwind + tokens de cor (terracota, dourado suave, verde profundo, marfim, grafite) | Identidade em `styles/tokens`, acessibilidade (contraste) validada |
| Ícones | Uma biblioteca única (ex.: Lucide) | Sem emojis na interface |
| Imagens | Recodificação para WebP/AVIF + variantes (miniatura, leitura) com biblioteca nativa de imagem | Desempenho em redes móveis |
| Testes | Vitest + Supertest + PostgreSQL real (contentor) + Playwright (fluxos) | Os 3 fluxos do enunciado automatizados |

## 9. Decisões que preciso que aprovem ou alterem

| # | Decisão | Proposta | Alternativa |
|---|---|---|---|
| **D1** | Arquitetura | **A**: Express separado + Next.js | B (só Next) se custo for prioridade |
| **D2** | Alojamento (API, web) | A decidir por ti: API sempre ligada; web com termos que permitam uso comercial | — |
| **D3** | Sessões | Opacas em BD (revogáveis) | JWT |
| **D4** | Upload | v1: **através da API** (validação e recodificação no servidor); URL pré-assinada direta só mais tarde, para páginas grandes de banda desenhada | Pré-assinado desde já |
| **D5** | Imagens de capítulos | Bucket **privado** + URL assinada (2 h) emitida após verificar acesso | Públicas (insegura para capítulos pagos) |
| **D6** | Migrações / acesso a dados | SQL manual + executor mínimo + Kysely | Drizzle ou node-pg-migrate |
| **D7** | Editor | TipTap, JSON como fonte de verdade, sem HTML guardado | Editor próprio |
| **D8** | Leitura anónima de capítulos **gratuitos** | Permitida (SEO e adesão); só ler, sem progresso nem comentários | Exigir login |
| **D9** | Tipos de capítulo | `locked` = desbloqueável **por capítulo** (moedas/compra); `exclusive` = reservado a quem tem direito explícito ou assinatura, **sem** preço por capítulo; `early_access` = bloqueado até `early_access_until`, depois fica livre | Outra definição de "exclusivo" |
| **D10** | Moderação de obras | Aprovação **ao nível da obra** (pendente→aprovada); capítulos de obra aprovada publicam-se logo e são moderados a posteriori (denúncias) | Aprovar cada capítulo |
| **D11** | Registo de escritor | Autosserviço (sem aprovação prévia) | Aprovação manual |
| **D12** | Fornecedor de email | Por escolher (SMTP genérico ou serviço transacional) | — |
| **D13** | 2FA para admin/moderador | Recomendado, **fora da v1** | Incluir na v1 |
| **D14** | Domínio | Necessário para cookies partilhados e CORS (`www.` + `api.` + `media.`) | — |
| **D15** | Visibilidade de obras `cancelled`/`archived` | Fora das listagens; acessíveis por ligação direta ao autor/admin | Visíveis ao público |

## 10. Credenciais necessárias (para quando as forneceres)
- **Aiven:** connection string e CA (`DATABASE_URL`, `DATABASE_CA_CERT_PATH`).
- **Cloudflare R2:** *account id*, access key/secret com âmbito nos 2 buckets, nomes dos buckets, domínio público.
- **Email:** fornecedor e credenciais (D12).
- **Mobile (ETAPA 10)** — fora do `.env`, nas variáveis seguras do Codemagic: keystore Android (ficheiro + passwords + alias), conta Google Play e chave de serviço; para iOS, conta Apple Developer, certificado de distribuição, *provisioning profile* e chave da API do App Store Connect.
Entrega-as por um canal seguro (cofre/variáveis do fornecedor), **nunca** em chat nem em Git.
