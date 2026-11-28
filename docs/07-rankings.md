# 07 — Critérios de ranking

Calculados **no backend** por um job (`work_ranking_scores`) a cada `JOB_RANKINGS_EVERY_MINUTES`; nunca no frontend. Os parâmetros abaixo são **propostas iniciais a calibrar com dados reais**; ficam em configuração, não no código das consultas.

**Elegibilidade comum:** obra visível publicamente (aprovada, `published|hiatus|completed`) e com **≥ 3 capítulos publicados** (evita obras vazias). O autor não influencia o ranking com a própria conta (visualizações e avaliações do autor ignoradas).

| Ranking | Critério | Proteção contra enviesamento |
|---|---|---|
| **Mais bem avaliadas** | Média bayesiana: `(v/(v+m))·R + (m/(v+m))·C`, com `R`=média da obra, `v`=nº de avaliações, `C`=média global, `m`=mínimo de votos (inicial **10**) | Poucas avaliações puxam para a média global, não para 5 estrelas. Obras com `v < 3` não entram |
| **Mais lidas** | Leitores únicos (distintos `viewer_key`) nos últimos 30 dias (`work_daily_stats`) | Contagem deduplicada por leitor/capítulo/dia; rajadas do mesmo utilizador não contam |
| **Mais populares** | `0.5·z(leitores 30d) + 0.2·z(favoritos) + 0.2·z(a ler agora) + 0.1·z(média bayesiana)` (z = normalização por *percentil* para não dominar a escala) | Mistura engajamento e qualidade |
| **Em tendência** | Crescimento de leitores únicos: `(últimos 7 d + 1) / (7 d anteriores + 5)` ponderado por `log(1 + leitores 7 d)` | Suavização (+1/+5) e peso de volume impedem que obras minúsculas dominem |
| **Atualizadas recentemente** | `last_chapter_published_at` decrescente | Só capítulos publicados contam (não rascunhos/edições) |
| **Mais acompanhadas** | Nº de leitores com a obra na estante `reading` (`work_stats.reading_count`) | Um registo por utilizador (PK) |
| **Novas descobertas** | Obras aprovadas nos últimos 30 dias com ≥3 capítulos, ordenadas por mistura de média bayesiana e leitores 7 d, com **rotação** para dar visibilidade a obras novas | Evita que só as já populares apareçam |

**Desempate:** pontuação → `last_chapter_published_at` → `id`. **Paginação:** cursor sobre (pontuação, id). **Cache:** resultado do job; leitura por índice (`wrs_*_idx`). **Anti-fraude (futuro):** deteção de picos anómalos por conta/IP; a v1 só deduplica.

Todos os rankings existem por **formato** (`/formats/:slug/works?sort=...`), para não misturar Webtoons, Mangás, Light Novels e Comics.
