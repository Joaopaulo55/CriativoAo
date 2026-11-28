# 08 — Plano de migração dos dados existentes

Princípios: **preservar, não corrigir** (as anomalias dos originais ficam registadas, não "arranjadas"); **idempotente** (reexecutar não duplica: `legacy_import_map`); **verificável** (SHA-256 e contagens antes/depois); **nunca apagar a origem**. Nada foi importado ainda (não há base de dados).

## 1. Inventário

| Origem | Conteúdo | Estado | Destino |
|---|---|---|---|
| Repositório do site, `assets/novels/MUNH/` | 1 obra, 10 capítulos HTML, 4 imagens | **Em mãos e verificado** (`legacy-archive/munh.manifest.json`) | `works`, `chapters`, `chapter_content`, `assets` |
| Backend CraoB — `data/users.json` | Contas | **Não recebido** (só `users.json` de exemplo no zip, datas de 2023, 2 contas com o mesmo hash) | `users`, `user_roles`, `user_profiles`, `author_profiles` |
| Backend CraoB — `data/obras.json` | Obras/capítulos criados no CRAO | **Não recebido** | `works`, `chapters`, ... |
| Backend CraoB — `data/activity.json` | Registo de atividade | **Não recebido** | Não migra (descartável) |
| THNC | Obra referenciada na página inicial | **Ficheiros não encontrados** (nunca existiram no histórico git) | **Pendente de recuperação** |
| Sombra do Vazio | Obra referenciada na página inicial | **Ficheiros não encontrados** | **Pendente de recuperação** |
| `index.html` do site (3 cartões) | Cartões escritos à mão; capas de 3 obras, só 1 existe | Cartões não são dados | Descartados; ver §5 |

## 2. MUNH — preservação integral

Fonte: `build-munh-manifest.py` sobre os ficheiros reais. **Obra:** *Monstros que Usam Nomes Humanos*, autor legado "João Paulo", estado legado "Em andamento", publicada em 14/06/2025.

### 2.1 Os 10 capítulos, na ordem original (0 a 9)

| Ordem | `seq` | `number_label` | Título proposto | Data legada | Palavras | Anomalias dos originais (registadas, não corrigidas) |
|---|---|---|---|---|---|---|
| 0 | 1 | Agradecimentos | Agradecimentos | 2025-06-19 | 243 | **Não está na lista de capítulos** do índice da obra (acessível só por ligação direta); `<div>` duplicado; emoji no `<title>` ("– 🥲") |
| 1 | 2 | 1 | O Menino de Olhar Vazio | 2025-06-14 | 454 | O índice chama-lhe "Monstros que Usam Nomes Humanos"; usa a tag inexistente `<h>` |
| 2 | 3 | 2 | O Céu que Sangra | 2025-06-16 | 559 | **O `<h1>` visível diz "Capítulo 1: O Menino de Olhar Vazio"** (copiado do cap. 1); o `<title>` está certo |
| 3 | 4 | 3 | Septa Doloris | 2025-06-16 | 401 | — |
| 4 | 5 | 4 | As Missões dos Condenados (Parte 1) | 2025-06-17 | 771 | `<h1>` sem "(Parte 1)" |
| 5 | 6 | 5 | As Missões dos Condenados (Parte 2) | 2025-06-17 | 880 | `<h1>` sem "(Parte 2)"; o índice chama-lhe "A Canção dos Condenados" |
| 6 | 7 | 6 | Quando o Último Opressor Cair (Parte 1) | 2025-06-19 | 460 | — |
| 7 | 8 | 7 | Quando o Último Opressor Cair (Parte 2) | 2025-06-19 | 427 | — |
| 8 | 9 | 8 | Litania para um Deus Morto | 2025-06-19 | 514 | — |
| 9 | 10 | 9 | O Côro dos Inocentes | 2025-06-19 | 430 | — |

Total: **5 139 palavras** nos 10 capítulos. Nenhum capítulo tem imagens incorporadas (`inline_images` vazio em todos).

**Regra de títulos:** `chapters.title` = título do `<title>` sem o sufixo do site (o mais completo e coerente). Os títulos divergentes (h1 e índice) ficam no relatório de migração (`migration-report.json`) para o autor decidir. **Nada é apagado do texto.**

### 2.2 Obra
| Campo | Valor | Origem |
|---|---|---|
| `title` | Monstros que Usam Nomes Humanos | h1 do índice |
| `synopsis` | 2 parágrafos do índice, **texto integral** | `.obra-sinopse` |
| `format` | `web-novel` | **Proposta minha**: o legado não indica formato |
| `genres` (≤3) | Fantasia, Drama, Mistério | **Proposta**: derivados dos rótulos legados |
| `tags` | `dark-fantasy`, `drama-psicologico`, `misterio`, `suspense-politico`, `aventura-tragica`, `horror-existencial` | Rótulos legados **verbatim** |
| `status` / `approval_status` | `published` / `approved` (`approved_by` = admin que corre a importação, motivo "importação do legado") | "Em andamento" |
| `language` | `pt` | — |
| `published_at` dos capítulos | Data legada às 00:00 em Africa/Luanda | Só há data, não hora |
| Estatísticas do índice (ex.: "24") | **Não migram.** São números escritos à mão; os contadores novos começam em 0 e só contam eventos reais | — |

### 2.3 Imagens (SHA-256 no manifesto)
| Ficheiro | Dimensões | Usada pelo site? | Tratamento |
|---|---|---|---|
| `Capa.png` | 1024×1024 | **Sim** (capa no índice) | Importada como capa (`purpose='cover'`), recodificada |
| `Capa1.png` | 1024×1024 | Não | **Preservada no arquivo**; não importada (ficaria órfã e seria apagada pelo job) |
| `Capa3.png` | 1024×1536 | Não | Idem |
| `Flux_Dev_...jpg` | 1120×1120 | Não | Idem |
As três não referenciadas ficam no arquivo com hash verificado. **Se as queres no CriativoAO** (p. ex. como imagens de abertura de capítulos ou capas alternativas), diz-me onde vão (D16).

### 2.4 Conversão do conteúdo (HTML → documento do editor)
1. Extrair o conteúdo de `.conteudo-capitulo` (o mais exterior; ignorar o `<div>` duplicado).
2. Converter para o esquema JSON do editor com **lista branca**: parágrafos, títulos, ênfase/negrito/sublinhado, citações, listas, separadores, links `http(s)`. `<h>` (inexistente) → título e `***` → separador, **sem alterar o texto**.
3. Remover `<script>`, atributos `on*`, estilos inline e qualquer tag fora da lista. Necessita de um parser HTML (dependência a instalar na ETAPA 3; sem rede aqui não o posso testar).
4. **Verificação automática:** o texto visível do documento resultante, normalizado, tem de ter o mesmo SHA-256 (`body_text_sha256`) e nº de palavras (`body_word_count`) que o manifesto. Diferença = a importação falha e nada é gravado.
5. Guardar `chapter_content(state='published')` e um `chapter_revisions(reason='import')` com o documento original convertido.

### 2.5 Decisões sobre MUNH que preciso de ti
- **D10a — Dono da obra:** o importador cria a obra para uma conta real. Quem? (Proponho a tua conta de escritor, `--owner-email`.) Sem conta não importo.
- **D10b — Capítulo 0 "Agradecimentos":** importo-o como capítulo publicado na posição 0 (comportamento original: acessível só por ligação direta). Preferes publicá-lo visível, ou como rascunho?
- **D10c — Títulos divergentes** (cap. 1, 2, 4, 5): confirmas a regra de §2.1 ou queres corrigir os títulos?
- **D10d — Formato/géneros** de §2.2: confirmas?
- **D16 — Imagens alternativas** de §2.3.

## 3. Contas e obras do backend legado

### 3.1 Mapeamento
| Legado (`users.json`) | Novo |
|---|---|
| `id` | `users.legacy_id` |
| `username` | `users.username` (normalizado para minúsculas, `[a-z0-9_]`, 3–30; **colisões e inválidos listados no relatório para decisão manual**) |
| `displayName`, `bio`, `avatar` | `user_profiles` (o avatar só migra se o ficheiro existir) |
| `role: admin` | papéis `reader`, `admin` (+ `author` só se tiver obras) |
| `role: escritor` | papéis `reader`, `author` + `author_profiles` |
| `password` (bcrypt) | `password_hash` com `password_algo='bcrypt'`; reescrito para Argon2id no 1.º login |
| — (não existia email) | `email NULL` e `must_reset_password=true`; no 1.º acesso o utilizador define email |

Se os hashes **não** forem exportados (só via API): `password_hash NULL`, `must_reset_password=true`, e a recuperação por email exige que a pessoa tenha um email associado: **para contas sem email, só um admin consegue ajudar** (definir email verificado por canal externo). Isto é uma limitação real do legado.

### 3.2 Obras do CRAO (`obras.json`)
Importadas pela mesma lógica de MUNH (conversão para o documento do editor, verificação por contagem). Campos do legado sem equivalente (p. ex. tipos livres) vão para tags ou para o relatório. **Só posso desenhar o importador final quando vir um `obras.json` real**; o esquema exato dos capítulos legados é inferido do código, não de dados.

## 4. Procedimento de execução (ETAPA 3/8, após aprovação e credenciais)
1. Backup verificado (docs/01) e `SHA256SUMS`.
2. Ambiente de teste: aplicar `db/migrations` num PostgreSQL local → importar → comparar → só depois produção.
3. `npm run cli -- import-munh --owner-email <...> --dry-run` (comando a criar na ETAPA 5) mostra o que faria e o relatório; sem `--dry-run` grava numa transação única (**tudo ou nada**).
4. Verificações pós-importação (automáticas): 10 capítulos, ordem 0–9, hashes de texto iguais, 1 capa, 0 imagens inline, obra visível no catálogo, capítulos legíveis por anónimo (são gratuitos).
5. Relatório final `migration-report.json` (contagens, anomalias, decisões).
6. Reexecutar é seguro: `legacy_import_map (site_repo, work, MUNH)` impede duplicados; alterações de conteúdo exigem `--force` explícito.

**Reversão:** a importação é transacional; se falhar nada fica. Depois de concluída, reverter = eliminação lógica da obra importada (os originais nunca são tocados).

## 5. Registo de pendências e perdas

| Item | Estado | Ação necessária |
|---|---|---|
| **THNC** | **Pendente de recuperação.** Referenciada na página inicial com capa `novels/THNC/Capa.png`; ficheiros ausentes do zip e do histórico git | Tu: localizar os ficheiros (cópia local, Netlify deploys antigos, outro branch). Não crio conteúdo nem a apresento como existente |
| **Sombra do Vazio** | **Pendente de recuperação.** Capa `novels/sombra/Capa.png` ausente | Idem |
| Capa referenciada em `assets/novels/monstros_que_usam_nomes_humanos/Capa.png` | Caminho inexistente (a real é `MUNH/Capa.png`) | Corrigida na importação (usa a de MUNH) |
| `data/users.json`, `obras.json`, `activity.json` de produção | **Não recebidos** | Backup (docs/01 §2) |
| Hashes de password | Só via Shell do Render | Se não houver: redefinição de password |
| Emails dos utilizadores legados | **Nunca existiram** | Recolha no 1.º acesso |
| Registo completo de atividades | API só devolve as 10 mais antigas | Não migra |
| Imagens enviadas via CRAO | No GitHub (se o upload alguma vez funcionou) | Verificar no repositório do site |
| Avaliações/favoritos/progresso do site antigo | Estavam em `localStorage` de cada browser: **irrecuperáveis** | Nenhuma; recomeçam vazios |
| Estatísticas escritas à mão no HTML (p. ex. "24") | Não são dados reais | Descartadas |
