# 04 — Permissões e acesso a capítulos

Tudo isto é verificado **no backend em cada pedido**. O frontend só esconde botões por conveniência.

## 1. Papéis e permissões

| Papel | Pode |
|---|---|
| `reader` (todos) | Ler, avaliar, comentar, favoritos/biblioteca, seguir escritores, denunciar, gerir o próprio perfil |
| `author` | Tudo o de `reader` + CRAO: criar/editar/publicar **as suas** obras, volumes, capítulos, uploads; ver as suas estatísticas |
| `moderator` | Permissões: `works.approve`, `works.moderate`, `chapters.moderate`, `comments.moderate`, `reports.review`, `users.view`, `stats.view`, `featured.manage` |
| `admin` | Todas as permissões, incluindo `users.suspend`, `users.manage_roles`, `access.grant/revoke`, `genres.manage`, `admin_logs.view` |

Propriedade (autor da obra) é regra de código, não permissão de BD: `work.author_id = session.user_id`. Um moderador **não** edita o texto de outro autor: só despublica/arquiva e deixa registo.

## 2. Algoritmo de leitura de capítulo

`GET /v1/works/:slug/chapters/:seq/content` executa, por esta ordem, e **para no primeiro resultado**:

```
1. Obra e capítulo existem e não estão eliminados            -> senão 404
2. Visibilidade da obra:
     pública  = approval_status='approved' AND status IN (published,hiatus,completed)
     se NÃO pública: só o autor ou quem tem works.moderate    -> senão 404 (não 403: não revelar existência)
3. Capítulo publicado (status='published' AND published_at <= now())
     se NÃO: só o autor ou chapters.moderate                  -> senão 404
4. Autor, admin, ou moderador com chapters.moderate            -> PERMITIR
5. Tipo de acesso:
     free                                                      -> PERMITIR  (anónimo ou autenticado; ver D8)
     early_access com now() >= early_access_until              -> PERMITIR  (trata-se como free)
     early_access antes dessa data, locked, exclusive          -> passo 6
6. Sem sessão                                                  -> 401
7. Direito ativo em chapter_access:
     revoked_at IS NULL AND (expires_at IS NULL OR expires_at > now())   -> PERMITIR
8. (futuro, inativo na v1) assinatura ativa que cubra o capítulo -> PERMITIR
9. Caso contrário                                              -> 403 {code:"chapter_locked"}  SEM conteúdo
```

**O que um leitor sem acesso vê:** metadados (número, título, `access_type`, `price_coins`, `teaser` escrito pelo autor, palavras, tempo de leitura) na listagem de capítulos. **Nunca** o corpo, nem imagens, nem o início do texto: o `teaser` é um campo à parte (≤500 car.), não um corte automático.

## 3. Vetores de contorno e como se fecham

| Tentativa | Defesa |
|---|---|
| Alterar o frontend / chamar a API à mão / adivinhar IDs | O corpo só sai de `/content` após o algoritmo; UUIDs + 403 sem conteúdo |
| Pedir a listagem de capítulos esperando o corpo | A listagem nunca inclui `doc` |
| Navegação seguinte/anterior a vazar texto | Só devolve `seq`, título e `access_type` |
| Imagens de capítulos pagos por URL direta | Bucket **privado**; URL assinada (2 h) só é emitida na resposta autorizada de `/content` |
| Cache/CDN a servir conteúdo a outro utilizador | `Cache-Control: private, no-store` em `/content`; nunca cachear por URL sem sessão |
| Pesquisa a indexar texto bloqueado | A pesquisa indexa só título/sinopse/tags da obra; **nunca** `chapter_content` |
| Endpoints de progresso/histórico/comentários a revelar texto | Devolvem só IDs/posições/texto do comentário |
| Capítulo agendado lido antes da hora | Passo 3 compara `published_at <= now()` no servidor |
| Acesso antecipado que "expira" sem job | Avaliado a cada pedido a partir de `early_access_until` |
| Conta suspensa continuar a ler | Sessões revogadas ao suspender; passo 6 verifica `users.status='active'` |
| Partilha de URL assinada | Risco residual: link válido até 2 h. Aceite na v1; mitigação futura: Worker com validação por sessão |
| Revogar um desbloqueio e o leitor manter acesso | Revogação = `revoked_at` + motivo; avaliada a cada pedido |

## 4. Desbloqueio manual (único mecanismo real na v1)
`POST /v1/admin/access-grants` com `{userId, chapterId, reason, expiresAt?}`:
1. Exige permissão `access.grant`.
2. Insere em `chapter_access` com `source='admin_grant'`, `granted_by`, `reason` (≥5 car., garantido por CHECK).
3. Escreve `admin_logs` (`access.grant`) na **mesma transação**; cria notificação `access_granted`.
4. Revogação análoga (`DELETE`, `access.revoke`, motivo obrigatório).
Um autor pode conceder acesso aos **seus** capítulos (`author_grant`) com os mesmos requisitos de motivo.

## 5. Mapeamento para o fluxo de testes do enunciado (§20)
| Passo do enunciado | Teste automático previsto |
|---|---|
| Criar capítulo gratuito / bloqueado | `POST` do autor com `access_type` free / locked |
| Leitor não autorizado tenta abrir bloqueado | `GET /content` → **403** `chapter_locked`, corpo **sem** `doc` |
| Autorizar por mecanismo administrativo real | `POST /admin/access-grants` por admin; linha em `admin_logs` |
| Leitor autorizado abre o conteúdo | `GET /content` → 200 com `doc` |
| Acesso persiste após logout/login | Novo login, mesmo `GET` → 200 (direito está na BD, não na sessão) |
| Tentativa via URL/pedido HTTP forjado | Casos negativos: sem sessão (401), outro utilizador (403), UUID inexistente (404), cabeçalhos manipulados (403) |
