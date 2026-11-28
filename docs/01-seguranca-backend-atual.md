# 01 — Proteção do backend atual (craob.onrender.com)

**Regra de trabalho:** não alterei nada em produção nem tenho acesso ao Render. Isto é um plano para executares tu, por ordem, com pontos de paragem. Nada aqui apaga utilizadores ou dados.

## 0. O risco que condiciona a ordem de tudo

O backend guarda os dados em ficheiros `data/*.json` **no disco do serviço**. Segundo a documentação do Render, um serviço tem sistema de ficheiros efémero por omissão: sem disco persistente, **as alterações aos ficheiros perdem-se em cada redeploy ou reinício**; discos persistentes só existem em serviços pagos e só preservam o que estiver sob o caminho de montagem do disco.

Consequências práticas:

1. **Alterar uma variável de ambiente no Render dispara normalmente um novo deploy.** Se não houver disco persistente em `data/`, esse deploy pode repor `users.json`/`obras.json` ao estado inicial (admin `admin`/`admin123` e mais nada).
2. Por isso **o backup vem antes de qualquer alteração**, incluindo "só" definir o `JWT_SECRET`.
3. Se o serviço corre em plano gratuito, os dados podem **já ter sido repostos** várias vezes (também há reinícios após inatividade). Nesse caso o que existe agora no servidor pode ser só o estado inicial. A exportação (passo 2) mostra-o sem risco.

## 1. Inspeção sem alterar nada (10 min)

No painel do Render, **só a ler**:

| Onde | O que verificar | Porque importa |
|---|---|---|
| Serviço → Settings | Plano (gratuito/pago) | Gratuito = sem disco persistente |
| Serviço → Disks | Existe disco? Caminho de montagem? | Só sobrevive o que está sob esse caminho. Se existir, tem de cobrir a pasta `data/` do `server.js` |
| Serviço → Environment | Existem `JWT_SECRET`, `GITHUB_TOKEN`, `GITHUB_OWNER/REPO/BRANCH` (ou nomes equivalentes)? | Sem `JWT_SECRET` o código usa o valor público `secreto_do_criativoao`: qualquer pessoa forja tokens de admin |
| Serviço → Logs / Events | Pedidos a `/api/github/*` ou `/api/users` que não reconheças; histórico de deploys | Sinais de abuso |
| GitHub → o repositório do site → Commits | Commits que não fizeste, sobretudo em `index.html`, `script.js`, `*.html` | O token do servidor escreve aqui |
| GitHub → Settings → Developer settings → tokens | Âmbito (scopes) do token usado e "última utilização" | Quanto maior o âmbito, maior o dano possível |

Para procurar adulteração no repositório do site (no teu computador):

```bash
git log --since="2025-01-01" --name-status --format='%h %an %ad %s' | head -80
git grep -n -E '<script[^>]+src="https?://' -- '*.html'     # scripts externos inesperados
git grep -n -E 'eval\(|document\.write|atob\(' -- '*.js' '*.html'
```
Neste clone que auditei, `git log --all` não mostra ficheiros gerados pelo CRAO (nem `assets/data/obras.json`), só a obra MUNH, que parece escrita à mão. Isto sugere que o fluxo de publicação via GitHub nunca escreveu neste repositório. **É um indício, não uma prova**: o clone pode estar desatualizado.

> **PARAGEM A:** responde-me com o que vês em Settings/Disks/Environment (sem colar valores de segredos) antes de continuar.

## 2. Backup (obrigatório antes de qualquer alteração)

**Opção A — Shell do Render** (se o teu plano a oferecer; pede ao Render em Serviço → Shell):
```bash
cd /opt/render/project/src        # confirmar: é a pasta onde está o server.js
ls -la data/
sha256sum data/*.json
cat data/users.json               # copiar o resultado para um ficheiro LOCAL e cifrado (contém hashes de passwords)
cat data/obras.json
cat data/activity.json
```
É a única forma de obter os **hashes de password** (a API remove-os). Sem eles, os utilizadores terão de redefinir a password.

**Opção B — Script de exportação só-leitura (sem tocar no servidor)**: `legacy-tools/export-legacy-from-api.mjs`.
```bash
cd legacy-tools
LEGACY_API_URL="https://craob.onrender.com/api" LEGACY_USER="admin" LEGACY_PASS="<password do admin>" \
  node export-legacy-from-api.mjs ./backup-render-AAAA-MM-DD
```
(Se o serviço estiver "a dormir" o primeiro pedido pode demorar cerca de um minuto.) Testado só contra um servidor simulado (10/10 casos), **não** contra o teu serviço real. Limitações herdadas da API: não exporta hashes; `activities` devolve só as 10 entradas mais antigas (bug de `slice(0,10).reverse()`).

**Opção C — as duas.** Recomendada.

Depois do backup:
```bash
cd backup-render-AAAA-MM-DD && sha256sum *.json > SHA256SUMS && cat MANIFEST.json
```
Guarda a pasta fora do Git (cofre cifrado). **Não avances sem confirmares que abres os ficheiros e que `users.json` tem os utilizadores que esperas.**

> **PARAGEM B:** diz-me "backup verificado" e quantos utilizadores/obras/capítulos contém.

## 3. Medidas imediatas no Render (depois do backup)

Por ordem de risco, **sem alterar código**:

1. **Definir `JWT_SECRET`** com valor aleatório: `openssl rand -base64 48`. Termina todas as sessões existentes (esperado). Não assumas que já existe: verifica o passo 1.
2. **Bloquear as rotas `/api/github/*`** — escolhe uma:
   - **2a (recomendada):** apagar a variável `GITHUB_TOKEN` (e as outras `GITHUB_*`) e **revogar o token no GitHub** (Settings → Developer settings → Tokens → Revoke). As rotas passam a falhar por configuração em falta, e mesmo que alguém recupere o token antigo já não funciona. Deixa de ser possível publicar via CRAO.
   - **2b:** manter o token e aplicar o patch `legacy-tools/server-hardening.patch` (ver §4), que desliga as rotas por defeito.
3. **Mudar a password da conta `admin`** (e eliminar contas de teste só depois do backup). Podes fazê-lo pela API do próprio CRAO enquanto estiver acessível.

**Isto interrompe funcionalidades essenciais?** O único consumidor das rotas `/api/github/*` é o `crao/js/generator.js` (linhas ~130–160 e ~221–281): grava `assets/data/obras.json`, `assets/novels/<id>/index.html`, `capitulo-N.html` e imagens. Bloquear significa que **o botão de publicar do CRAO deixa de funcionar**. Como não há rasto no histórico git de que alguma vez tenha escrito neste repositório, o impacto provável é nulo, mas **confirma tu se alguém usa esse fluxo hoje**. O CriativoAO público (Netlify) continua a servir os ficheiros estáticos que já lá estão.

> **PARAGEM C:** diz-me se alguém publica via CRAO atualmente. Se sim, usa 2b e planeamos a janela.

## 4. O patch de endurecimento (opcional, para tu reveres e aplicares)

`legacy-tools/server-hardening.patch` (só `server.js`). **Não foi aplicado em lado nenhum.** Faz:

| Alteração | Efeito |
|---|---|
| `JWT_SECRET` obrigatório (≥32 caracteres, rejeita o valor público) | O servidor **recusa arrancar** sem ele |
| Fim do `admin`/`admin123` embutido | O admin só é criado se `BOOTSTRAP_ADMIN_PASSWORD` (≥12 car.) existir |
| `/api/github/*` desligadas por defeito (HTTP 410); com `LEGACY_GITHUB_ROUTES=on`: só admin + lista de caminhos permitidos | Fecha o vetor "escritor altera `index.html`/`script.js`" |
| Validação de `obraId`, tipo de imagem e remoção do temporário em erro | Fecha o path traversal no upload |
| Limite de 8 falhas de login / 10 min / IP, com `trust proxy` | Trava força bruta sem bloquear todos os utilizadores atrás do proxy |

Testes (executados, com módulos simulados em vez de Express real): **25/25 passam** (`legacy-tools/tests/`). Isso valida a lógica, não o comportamento dentro do Render. Limitações: o limitador é em memória (perde-se ao reiniciar); `trust proxy = 1` assume um só proxy (confirmar); o filtro de imagem confia no mimetype declarado.

**Ordem se aplicares o patch:** (1) backup; (2) definir `JWT_SECRET` **e** `BOOTSTRAP_ADMIN_PASSWORD` no Render; (3) só então fazer deploy do patch. Se aplicares sem `JWT_SECRET`, o serviço não arranca. Se o disco for efémero e não definires `BOOTSTRAP_ADMIN_PASSWORD`, ficas sem nenhum admin após o deploy.

## 5. Verificação depois das medidas (comandos para correres)

```bash
API=https://craob.onrender.com/api
# 1) rota GitHub sem token -> 401; com token de escritor -> 403/410/500 (nunca 200)
curl -s -o /dev/null -w "%{http_code}\n" -X POST $API/github/save-file -H 'Content-Type: application/json' -d '{"path":"/index.html","content":"x","message":"t"}'
# 2) token forjado com o segredo ANTIGO tem de falhar (precisa de jsonwebtoken instalado, p.ex. dentro do repo CraoB após npm i):
node -e "console.log(require('jsonwebtoken').sign({userId:1,role:'admin'},'secreto_do_criativoao'))" > /tmp/forged
curl -s -o /dev/null -w "%{http_code}\n" $API/users -H "Authorization: Bearer $(cat /tmp/forged)"   # esperado: 401 ou 403, NUNCA 200
# 3) login com admin/admin123 tem de falhar
curl -s -o /dev/null -w "%{http_code}\n" -X POST $API/login -H 'Content-Type: application/json' -d '{"username":"admin","password":"admin123"}'   # esperado: 401
```
Cola-me os códigos HTTP. Não declaro o serviço protegido sem eles.

## 6. Se a exportação falhar: o que fica por migrar

| Dado | Como o recuperaria | Se falhar |
|---|---|---|
| Hashes de password | Só via `data/users.json` (Shell) | Utilizadores redefinem a password (exige email: ver abaixo) |
| Utilizadores (username, role, displayName, bio, avatar) | `GET /api/users` ou `users.json` | Têm de se registar de novo |
| Obras e capítulos criados no CRAO | `GET /api/obras` (admin vê todas) | **Perdidos** se o disco foi reposto e não existe cópia |
| Imagens enviadas pelo CRAO | Estão no repositório GitHub, não no servidor | Recuperáveis do Git se o upload funcionou |
| Registo de atividades | Só as 10 mais antigas via API; completo só via Shell | Descartável: não afeta funcionalidades |
| **Emails** | **Nunca existiram** no backend legado | Contas migradas ficam sem email e têm de o definir no 1.º acesso |

Qualquer item que não consiga recuperar fica registado em `docs/08-migracao-de-dados.md`, secção "Registo de perdas", antes de avançarmos.

## 7. Reversão

Todas as medidas do §3 são reversíveis (voltar a definir variáveis; reativar rotas com `LEGACY_GITHUB_ROUTES=on` se aplicado o patch). O que **não** é reversível é um redeploy sem disco persistente: por isso o backup vem primeiro.
