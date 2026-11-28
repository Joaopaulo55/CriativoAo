# 05 — Contrato da API (v1)

Contrato de desenho para CriativoAO (leitura), CRAO (estúdio) e Admin. **Nada implementado.** Na ETAPA 3 os esquemas Zod em `packages/shared` passam a ser a fonte; daí gera-se OpenAPI e os testes de contrato.

## Convenções
- Base: `https://api.<domínio>/v1` · JSON UTF-8 · campos em `camelCase` · datas ISO-8601 UTC · IDs `uuid`; obras por `slug`, capítulos por `seq`.
- **Auth:** cookie de sessão (web) **ou** `Authorization: Bearer <token>` (nativo). Pedidos com cookie e método não seguro exigem `Origin` permitido + cabeçalho `X-Requested-With: criativoao`.
- **Sucesso:** `{ "data": ..., "meta": { "nextCursor": "..."? } }`. **Erro:** `{ "error": { "code": "chapter_locked", "message": "...", "details": {...}?, "requestId": "..." } }`.
- **Paginação:** `?limit=` (1–50, omissão 20) + `?cursor=` opaco. Painel admin pode usar `?page=`/`?pageSize=`.
- **Idempotência:** `Idempotency-Key` aceite em criações sensíveis (concessões de acesso, confirmação de upload).
- **Concorrência otimista:** gravação de rascunho exige `baseRevision`; se desatualizada → `409 revision_conflict` com a revisão atual (o editor nunca sobrescreve em silêncio).
- **Códigos:** 400 `validation_error` · 401 `unauthenticated` · 403 `forbidden` / `chapter_locked` · 404 `not_found` · 409 conflito · 413 `file_too_large` · 415 `unsupported_media_type` · 422 regra de negócio · 429 `rate_limited` (com `Retry-After`) · 501 `payments_not_configured` · 503 `email_not_configured`.
- **Privacidade:** todas as respostas públicas passam por um único serializador que aplica as definições de privacidade (estatísticas, avaliações, biblioteca, seguidos). Não há campos opcionais "esquecidos" por endpoint.
- Legenda de acesso: **P** público · **U** autenticado · **A** autor da obra · **perm** permissão RBAC.

## 1. Autenticação e conta
| Método | Caminho | Acesso | Descrição |
|---|---|---|---|
| POST | /auth/register | P | `{email, username, password, accountType: "reader"\|"author", displayName}`. `author` cria `author_profiles` + papéis. Devolve sessão |
| POST | /auth/login | P | `{identifier (email ou username), password}`. Rate limit; erro genérico. Migra bcrypt→argon2id |
| POST | /auth/logout | U | Revoga a sessão atual |
| POST | /auth/logout-all | U | Revoga todas as sessões |
| GET | /auth/sessions | U | Lista sessões ativas (cliente, última utilização) |
| DELETE | /auth/sessions/:id | U | Termina uma sessão |
| POST | /auth/verify-email | P | `{token}` |
| POST | /auth/verify-email/resend | U | 503 se email não configurado |
| POST | /auth/forgot-password | P | Resposta idêntica exista ou não a conta; 503 se email não configurado |
| POST | /auth/reset-password | P | `{token, newPassword}`; revoga sessões |
| POST | /auth/become-author | U | Leitor passa a escritor (cria `author_profiles`) |
| GET | /me | U | Conta, papéis, perfil, `capabilities` (ex.: `canUseCrao`) |
| PATCH | /me | U | Perfil e privacidade (`displayName`, `bio`, `showLibrary`, ...) |
| PUT | /me/links | U | Redes sociais (https apenas) |
| POST | /me/password | U | `{currentPassword, newPassword}` |

## 2. Descoberta e catálogo (CriativoAO)
| Método | Caminho | Acesso | Descrição |
|---|---|---|---|
| GET | /home | P | Secções: destaques, recomendações, populares, atualizações recentes, descobertas (cada uma via rankings do backend) |
| GET | /works | P | Filtros: `q`, `format`, `genre`, `tag`, `author`, `status`, `language`; `sort` = `updated`\|`popular`\|`rating`\|`new`\|`title`; paginação |
| GET | /formats · /genres · /tags | P | Taxonomias ativas |
| GET | /formats/:slug/works | P | Página própria por formato (sem misturar formatos) |
| GET | /genres/:slug/works | P | Página por género |
| GET | /rankings/:kind | P | `kind` ∈ `popular`,`most-read`,`top-rated`,`trending`,`recently-updated`,`most-followed`,`new` (ver 07) |
| GET | /search | P | Obras e autores; `type=works\|authors` |
| GET | /works/:slug | P | Detalhe; contadores só se permitido pela privacidade do autor |
| GET | /works/:slug/chapters | P | Índice com metadados e `access` por capítulo (**sem corpo**) |

## 3. Leitura
| Método | Caminho | Acesso | Descrição |
|---|---|---|---|
| GET | /works/:slug/chapters/:seq | P | Metadados + `prev/next` + `access: {allowed, reason}` |
| GET | /works/:slug/chapters/:seq/content | P/U | **Aplica o algoritmo de 04.** 200 `{doc, assets: {id: signedUrl}}` · 401 · 403 `chapter_locked` (sem corpo). `Cache-Control: private, no-store` |
| PUT | /reading/progress | U | `{chapterId, progress 0..1, anchor?, completed?}`; chamado automaticamente (debounce) |
| GET | /me/reading/continue | U | Retomar: última posição por obra |
| GET | /me/reading/history | U | Histórico paginado |
| POST | /works/:slug/view | P | Regista visualização (deduplicada); anónimos por hash |

## 4. Biblioteca, social
| Método | Caminho | Acesso | Descrição |
|---|---|---|---|
| GET/PUT/DELETE | /me/library/:workId | U | Estante e favorito (`shelf`, `isFavorite`) |
| GET | /me/library | U | Lista com filtros |
| PUT/DELETE | /authors/:userId/follow | U | Seguir/deixar de seguir (não a si próprio) |
| GET | /me/following | U | Autores seguidos |
| PUT/DELETE | /works/:slug/rating | U | `{stars 1..5}` upsert; não permitido ao autor da obra |
| GET | /works/:slug/ratings/summary | P | Média/quantidade (respeitando privacidade) |
| GET | /chapters/:id/comments | P | Comentários visíveis (+ respostas); só se o capítulo for legível ou público |
| POST | /chapters/:id/comments | U | `{body, parentId?}` texto simples ≤2000; rate limit |
| PATCH/DELETE | /comments/:id | U | Editar/apagar o próprio |
| POST | /reports | U | `{targetType, targetId, reason, details?}` |
| GET | /me/notifications | U | Paginado; `?unread=true` |
| POST | /me/notifications/read | U | `{ids}` ou `{all:true}` |
| GET | /users/:username | P | Perfil público (aplica privacidade) |
| GET | /authors/:username | P | Perfil de escritor, obras publicadas, estatísticas se públicas |

## 5. CRAO (escritor)
| Método | Caminho | Acesso | Descrição |
|---|---|---|---|
| GET | /crao/dashboard | A | Resumo (obras, rascunhos, agendados, estatísticas) |
| GET/POST | /crao/works | A | Listar/criar obra (`formatId` com `authoringEnabled`) |
| GET/PATCH | /crao/works/:id | A | Editar metadados, géneros, tags, capa |
| POST | /crao/works/:id/submit | A | `draft→in_review` (`approval_status='pending'`) |
| POST | /crao/works/:id/status | A | `hiatus`, `completed`, `cancelled`, `archived` (conforme regras de transição) |
| DELETE | /crao/works/:id | A | Eliminação lógica com confirmação (`{confirmTitle}`) |
| GET/POST | /crao/works/:id/volumes | A | Volumes/temporadas/arcos |
| PATCH/DELETE | /crao/volumes/:id | A | |
| PUT | /crao/works/:id/order | A | Reordenar volumes e capítulos numa única operação atómica |
| GET/POST | /crao/works/:id/chapters | A | Listar/criar capítulo (cria rascunho vazio) |
| GET | /crao/chapters/:id | A | Metadados + rascunho (`doc`, `revision`) |
| PATCH | /crao/chapters/:id | A | Título, `numberLabel`, `teaser`, `accessType`, `earlyAccessUntil`, `priceCoins` |
| PUT | /crao/chapters/:id/draft | A | **Autosave**: `{doc, baseRevision}` → `{revision, savedAt}`; 409 em conflito; valida `doc` com o esquema do editor |
| GET | /crao/chapters/:id/preview | A | Renderização igual à do leitor, com o rascunho |
| POST | /crao/chapters/:id/publish | A | Copia rascunho→publicado; snapshot em `chapter_revisions`; atualiza contadores; notifica seguidores |
| POST | /crao/chapters/:id/schedule | A | `{publishAt}` (futuro) |
| POST | /crao/chapters/:id/unpublish | A | |
| DELETE | /crao/chapters/:id | A | Eliminação lógica com confirmação |
| GET | /crao/calendar | A | Capítulos agendados/publicados por intervalo |
| GET | /crao/works/:id/stats | A | Visualizações, leitores únicos, avaliações, favoritos, seguidores (série diária) |
| GET | /crao/works/:id/comments · /ratings | A | Comentários e avaliações recebidos |
| PATCH | /crao/author-profile | A | Bio de autor, banner, privacidade de estatísticas/avaliações |
| POST | /crao/chapters/:id/access-grants | A | Concessão a leitor nos **seus** capítulos (motivo obrigatório) |

## 6. Uploads
| Método | Caminho | Acesso | Descrição |
|---|---|---|---|
| POST | /uploads/images | U/A | `multipart/form-data` com `purpose` (`avatar`, `cover`, `banner`, `chapter_image`) e, conforme o caso, `workId`/`chapterId`. Valida *magic bytes*, tamanho, pixels; recodifica; grava no R2; devolve `{assetId, width, height, url?}`. `cover`/`banner`/`chapter_image` exigem ser autor da obra |
| DELETE | /uploads/:assetId | dono | Marca para remoção se não estiver em uso |
Dimensões e formatos em `06-armazenamento-r2.md`. **Sem credenciais R2 configuradas a API responde 503 `storage_not_configured`** (não simula sucesso).

## 7. Administração (`/admin/*`; cada rota exige a permissão indicada)
| Método | Caminho | Permissão | Descrição |
|---|---|---|---|
| GET | /admin/users · /admin/users/:id | `users.view` | Pesquisa e detalhe |
| POST | /admin/users/:id/suspend · /unsuspend | `users.suspend` | Motivo obrigatório; revoga sessões |
| PUT | /admin/users/:id/roles | `users.manage_roles` | |
| GET | /admin/authors | `users.view` | |
| GET | /admin/works?approval=pending | `works.approve` | Fila de revisão |
| POST | /admin/works/:id/approve · /reject | `works.approve` | Rejeição exige motivo; notifica autor |
| POST | /admin/works/:id/unpublish | `works.moderate` | |
| POST | /admin/chapters/:id/unpublish | `chapters.moderate` | |
| GET | /admin/comments?status= · PATCH /admin/comments/:id | `comments.moderate` | Ocultar/remover com motivo |
| GET | /admin/reports · PATCH /admin/reports/:id | `reports.review` | Resolver/dispensar com nota |
| GET/POST/PATCH | /admin/genres · /admin/tags · /admin/formats | `genres.manage` | |
| GET/POST/DELETE | /admin/featured | `featured.manage` | |
| GET | /admin/ratings | `stats.view` | |
| GET | /admin/stats | `stats.view` | |
| POST | /admin/access-grants | `access.grant` | Ver 04 §4 |
| DELETE | /admin/access-grants/:id | `access.revoke` | |
| GET | /admin/access-grants | `access.grant` | Histórico de desbloqueios |
| GET | /admin/logs | `admin_logs.view` | Filtros por ator/ação/alvo/data |

## 8. Reservados (existem no contrato, **não operacionais na v1**)
`POST /me/purchases`, `POST /payments/webhook/:provider`, `GET /me/wallet`, `POST /me/subscriptions` → **501 `payments_not_configured`** enquanto `PAYMENTS_PROVIDER` estiver vazio. Notificações push e leitores avançados de mangá/webtoon: sem endpoints na v1.

## 9. Validações transversais
Todo o corpo/consulta/parâmetro passa por Zod antes de chegar à lógica. Limites: título 150, subtítulo 200, sinopse 5000, comentário 2000, bio 1000/2000, nº de géneros ≤3, tags ≤10, tamanho de JSON de rascunho ≤ 1 MB. Tudo o que a BD também impõe (CHECKs) devolve 422 amigável em vez de 500.
