# 03 — Modelo de dados (ER)

43 tabelas em `db/migrations/0001–0005`. **Estado:** estrutura verificada estaticamente; `db/verify.sql` (45 regras de integridade) ainda por executar. Os 3 diagramas Mermaid têm **sintaxe válida** (verificada com o parser do Mermaid); não foram renderizados visualmente por falta de browser no ambiente.

## Diagrama 1 — Identidade e perfis

```mermaid
erDiagram
  users ||--o| user_profiles : "perfil de leitor"
  users ||--o| author_profiles : "perfil de escritor (opcional)"
  users ||--o{ user_roles : tem
  roles ||--o{ user_roles : atribuido
  roles ||--o{ role_permissions : concede
  permissions ||--o{ role_permissions : inclui
  users ||--o{ sessions : abre
  users ||--o{ auth_tokens : "verificar email / recuperar"
  users ||--o{ profile_links : "redes sociais"
  users ||--o{ assets : carrega
  user_profiles }o--o| assets : avatar
  author_profiles }o--o| assets : banner
```

## Diagrama 2 — Obras e conteúdo

```mermaid
erDiagram
  author_profiles ||--o{ works : escreve
  formats ||--o{ works : classifica
  works ||--o{ work_genres : tem
  genres ||--o{ work_genres : agrupa
  works ||--o{ work_tags : tem
  tags ||--o{ work_tags : etiqueta
  works ||--o{ volumes : organiza
  works ||--o{ chapters : contem
  volumes ||--o{ chapters : agrupa
  chapters ||--o{ chapter_content : "rascunho e publicado"
  chapters ||--o{ chapter_revisions : historico
  chapters ||--o{ chapter_assets : "imagens no texto"
  chapters ||--o{ chapter_pages : "paginas (futuro)"
  assets ||--o{ chapter_assets : usada
  assets ||--o{ chapter_pages : usada
  works }o--o| assets : capa
  works ||--|| work_stats : contadores
  works ||--o| work_ranking_scores : ranking
```

## Diagrama 3 — Comunidade, acesso e operação

```mermaid
erDiagram
  users ||--o{ follows : segue
  author_profiles ||--o{ follows : seguido
  users ||--o{ library_entries : biblioteca
  works ||--o{ library_entries : guardada
  users ||--o{ reading_history : le
  chapters ||--o{ reading_history : progresso
  users ||--o{ ratings : avalia
  works ||--o{ ratings : recebe
  chapters ||--o{ comments : tem
  users ||--o{ comments : escreve
  comments ||--o{ comments : respostas
  users ||--o{ reports : denuncia
  users ||--o{ notifications : recebe
  users ||--o{ chapter_access : "direito de leitura"
  chapters ||--o{ chapter_access : desbloqueado
  purchases ||--o{ chapter_access : origem
  purchases ||--o{ payment_transactions : "pagamento (inativo)"
  users ||--|| wallets : "moedas (inativo)"
  users ||--o{ wallet_ledger : movimentos
  users ||--o{ subscriptions : "assinatura (inativo)"
  users ||--o{ admin_logs : "acoes administrativas"
  works ||--o{ featured_slots : destaque
  works ||--o{ chapter_view_events : visualizacoes
```

## Decisões de modelação

| Tema | Decisão | Porquê |
|---|---|---|
| Conta única | `users` + `user_roles`; `author_profiles` existe só para escritores | Leitor e escritor são a mesma conta; novos tipos de conta = novas linhas em `roles` |
| Utilizadores legados sem email | `email` pode ser `NULL` **apenas** se `legacy_id` estiver preenchido (CHECK) | O backend antigo nunca teve emails; contas novas têm de ter |
| Estado da obra | Dois eixos: `status` (7 estados do enunciado) e `approval_status` (moderação), com CHECKs de coerência | "Publicada **e aprovada**" fica garantido pela BD: não se publica sem aprovação auditada |
| Rascunho vs publicado | `chapter_content` com `state` ∈ {draft, published}; autosave só toca no rascunho | O leitor nunca vê texto a meio de edição; "Publicar" é uma ação explícita |
| Conteúdo | `doc jsonb` (editor), sem HTML guardado | Elimina uma classe inteira de XSS; imagens por `assetId`, resolvidas ao ler |
| Ordem de volumes/capítulos | `position` inteiro **sem UNIQUE**; app reescreve 0..n-1 numa transação; desempate por `seq` | Reordenar sem constraints diferidas; soft-delete não "prende" posições. `verify` futuro deve detetar duplicados |
| URLs estáveis | `chapters.seq` imutável por obra (gerado por `works.next_chapter_seq`) | Reordenar/renumerar não parte ligações; `number_label` é só texto de apresentação ("Prólogo", "12.5") |
| Contadores | Em `work_stats` (fora de `works`), mantidos pela app + reconciliação noturna | Evita escritas quentes e alterações de `works.updated_at` por cada visualização |
| Visualizações | `chapter_view_events` deduplicadas por (capítulo, leitor, dia) com `viewer_key` = hash | Impede inflacionar views; não guarda IP/UA |
| Acesso | `chapter_access` única fonte de verdade; índice único parcial = 1 direito ativo por (utilizador, capítulo) | Impossível duplicar; histórico de revogações preservado |
| Auditoria | `admin_logs` append-only + CHECK de motivo em concessões manuais e ajustes | Cada desbloqueio manual fica com quem, quando e porquê |
| Monetização | Tabelas criadas, **sem código que as escreva na v1** | "Preparar" ≠ "implementar"; `payment_transactions.provider` sem DEFAULT |
| Eliminação lógica | `deleted_at` em `users`, `works`, `chapters`, `comments`, `assets` | Preserva histórico/FKs; índices parciais ignoram eliminados |
| IDs | `uuid` nas entidades públicas; `bigint identity` em logs/eventos | Sem enumeração; eficiência onde há volume |
| Pesquisa | FTS `portuguese` (nativo) em 0002; `pg_trgm`/`unaccent` opcionais em 0006 | A pesquisa básica não depende de extensões por confirmar |

## Regras que o BACKEND tem de aplicar (a BD não consegue)
1. O autor **não** avalia a própria obra.
2. Respostas a comentários só 1 nível (o pai tem `parent_id IS NULL`).
3. Só se segue quem tem `author_profiles`; `ratings`/`comments` só em obras visíveis ao utilizador.
4. Limite de géneros (≤ 3) e tags (≤ 10) por obra.
5. Atualizar `work_stats` na mesma transação de rating/favorito/visualização.
6. `access_level` da obra é rótulo informativo; a regra efetiva é por capítulo.
7. Ao conceder acesso sobre um direito **expirado e não revogado**, reutilizar a linha (UPDATE) em vez de inserir.
8. Ficheiros órfãos: `chapter_assets`/`works.cover_asset_id` atualizados a cada gravação; o job marca `assets.status='orphaned'` após período de graça.

## Retenção sugerida
`sessions`/`auth_tokens` expirados: apagar após 30 dias · `chapter_view_events`: agregar em `work_daily_stats` e apagar após 90 dias · `chapter_revisions`: manter as últimas 20 por capítulo + todas as de publicação · `notifications` lidas: 90 dias · `admin_logs`: **nunca apagar** sem decisão explícita.

## Índices principais (todos nos `.sql`)
Catálogo público (parcial por visibilidade), fila de revisão, FTS, ordem de capítulos, capítulos agendados, histórico de leitura por utilizador/obra, direitos de acesso ativos, fila de denúncias, não lidas por utilizador, rankings por métrica.
