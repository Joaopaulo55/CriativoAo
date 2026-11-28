# 10 — ETAPA 4: Identidade e interfaces (relatório)

**Estado honesto:** a identidade visual, a biblioteca de componentes, os ecrãs e a lógica de sessão estão escritos e verificados por testes automáticos. **O Next.js nunca foi executado** (sem rede para o instalar): `next dev`, `next build`, hidratação, navegação e o aspeto visual real num browser **não foram verificados**. Conforme combinado (opção b), isto está desenhado para minimizar o risco, mas a etapa **não deve ser dada como fechada** até passar o gate do §6.

## 1. O que foi entregue

| Área | Ficheiros | Notas |
|---|---|---|
| Identidade | `packages/shared/src/design/{tokens,contrast,css,logo}.ts`, `apps/web/src/styles/{tokens.css,tailwind-theme.json,globals.css}` | Paleta (terracota, dourado suave, verde profundo, marfim, grafite), 2 identidades × claro/escuro. `tokens.css` e o tema do Tailwind são **gerados** de `tokens.ts` (teste impede desvios) |
| Componentes | `apps/web/src/components/ui/*` | Button, LinkButton, TextField, PasswordField, AccountTypePicker, Alert, Spinner, Skeleton, EmptyState, Card, Badge, Avatar, PageHeader, Logo, Icon |
| Molduras | `components/shell/*` | CriativoAO (cabeçalho + barra inferior móvel), CRAO (barra lateral verde + barra superior/inferior), tema claro/escuro |
| Ecrãs | `components/views/*`, `features/auth/forms.tsx`, `app/**` | Início, Entrar, Criar conta (leitor ou escritor), Conta, Painel CRAO, 404, erro, guia de estilo (só em desenvolvimento) |
| Sessão | `features/auth/*`, `packages/shared/src/api-client.ts` | Estado, ações, guardas, cliente HTTP com CSRF, cookies e Bearer |
| PWA | `public/manifest.webmanifest`, `public/icons/*`, `src/app/{icon.svg,apple-icon.png}` | Ícones gerados da mesma geometria do logótipo; versão "maskable" |
| Pré-visualização | `apps/web/preview/*` | 42 páginas HTML autónomas + índice: **abra `preview/index.html`** |
| Refatoração | API passa a importar validação/tipos de `@criativoao/shared` | Uma só fonte de regras (95 testes da API continuam a passar) |

### O que NÃO existe de propósito (regra 19: sem páginas que só aparentam funcionar)
Catálogo, pesquisa, leitor, favoritos, rankings, perfis públicos, editor, obras, calendário, estatísticas e administração **não têm ecrãs** porque a API correspondente ainda não existe (ETAPAS 5 a 8). Não há dados fictícios nem links mortos (um teste verifica-o). Onde falta conteúdo, os ecrãs dizem a verdade ("O catálogo ainda está vazio"; "O estúdio está em construção").

## 2. Identidade visual
- **CriativoAO (leitura):** marfim e terracota, títulos com serifa (pilha do sistema: Iowan/Palatino/Georgia), tom editorial. **CRAO (estúdio):** neutros e verde profundo, barra lateral verde, tom de ferramenta. O **dourado** liga as duas.
- Sem estereótipos nem motivos decorativos: as formas do logótipo são geométricas (livro aberto + sol; aparo).
- Sem emojis: ícones Lucide (via `react-icons/lu`). Fontes: pilhas de sistema (zero descarregamentos); fontes próprias podem entrar depois.
- Mobile-first: barra inferior com área segura do iPhone, alvos ≥ 44 px, campos a 16 px (sem zoom no iOS), `prefers-reduced-motion`, tema do sistema ou forçado.

## 3. Verificações executadas (resultados reais)
| Verificação | Resultado |
|---|---|
| Contraste WCAG AA de **todos** os pares de cores, nas 2 identidades × 2 modos | cumpre (margem mínima 3,44 em componentes; calculador validado com valores de referência da WCAG) |
| Contraste **em contexto** (cor herdada dos pais, estados hover/selecionado) em 21 ecrãs/estados | cumpre; **encontrou e corrigi um defeito real**: nome "CRAO" a 1,33:1 sobre a barra verde |
| Cascata CSS dos temas (especificidade, ordem, `@media`) para 18 combinações + teste de mutação | cumpre |
| Compilação **real** do Tailwind 3.4: cada classe usada gera CSS; paleta por omissão desligada | cumpre |
| Conflitos de utilitários (ex.: `h-4`+`h-5`) | encontrei 2 (ícone, botão do cabeçalho), corrigidos |
| Acessibilidade estrutural: 1 `h1`, cabeçalhos sem saltos, ids únicos, labels/`aria-describedby` válidos, nomes acessíveis | cumpre |
| Regras do projeto: sem emojis, sem `href="#"`, sem handlers vazios, `button` com `type`, sem links para páginas inexistentes, `localStorage` só no tema | cumpre |
| Ícones PWA **pixel a pixel**: dimensões, cantos transparentes, zona segura "maskable" | cumpre |
| Testes de lógica (sessão, login/registo/logout, erros em português, tema, navegação, redirecionamento seguro) | cumpre |
| Type-check estrito (`tsc`): shared 0 erros, API 0 erros, web 0 erros | ver limitação abaixo |

**Totais medidos no fim (cópia limpa):** `@criativoao/shared` 29 · `@criativoao/api` 95 (+6 de integração PostgreSQL, ignorados sem BD) · `@criativoao/web` 88 = **212 testes a passar, 0 falhas**.

Nota: ao passar pela pasta de entrega, o `icon.svg` recebeu um bloco `<metadata>` de proveniência (C2PA). É inofensivo e o teste do favicon compara a geometria sem esse bloco; `npm run icons` regenera o SVG limpo.

## 4. O que NÃO foi verificado (lista completa)
| Peça | Porquê | Como será verificada |
|---|---|---|
| `next dev` / `next build` / hidratação / rotas | Sem rede para instalar o Next | Gate §6 passos 1 a 3 |
| Aspeto visual real (espaçamentos, quebras de linha, ecrãs pequenos) | Sem browser neste ambiente | Pré-visualização estática + gate §6 passo 4 |
| Hooks e efeitos: `AuthProvider`, contentores, formulários com estado, `ThemeToggle`, foco após erro | Sem DOM (a lógica está testada à parte; a ligação não) | Gate §6 passo 4 (checklist manual) |
| Tipos reais de React/Next | O `tsc` usou declarações mínimas (`any`) para react/next; **os meus tipos (props, estados, API) foram verificados**, os de React não | `npm run typecheck` com `@types/react` |
| Fluxo completo web ↔ API ↔ PostgreSQL | API nunca correu com Express/PG | Gates das ETAPAS 3 e 4 |
| Desempenho (Lighthouse), SEO, CSP | Sem browser | ETAPA 9 |

## 5. Decisões e desvios
| Tema | Plano | Feito | Porquê |
|---|---|---|---|
| Tailwind | 4 (implícito) | **3.4** | É a versão que consegui compilar aqui: provei que cada classe gera CSS. Migrar para 4 mais tarde é possível |
| Next | — | **15** (App Router), sem `middleware`, sem `next/image`/`next/font`, sem rotas dinâmicas | Reduz sensibilidade a versões que não posso testar |
| Rotas privadas | proteção por middleware | **Guardas no cliente** (+ a API é a autoridade) | O conteúdo privado vem sempre da API (que verifica a sessão); o guarda só decide o que mostrar. Sem redirecionamento automático: mostra um painel com "Entrar" |
| Cookies | domínio partilhado | **Duas opções documentadas**: proxy `/api` por rewrite, ou subdomínios do mesmo site | Entre domínios diferentes o cookie não seguiria (SameSite=Lax) |
| Ícones | Lucide | `react-icons/lu` (mesmo conjunto) | Já disponível para testar |
| Testes de UI | Playwright | `react-dom/server` + mini-parser | Sem browser/DOM; os fluxos reais ficam para o gate manual e para a ETAPA 9 |
| Tema | — | Preferência em `localStorage` (só UI) | Não é dado importante; script inline evita o "flash" |

## 6. Gate de aceitação da ETAPA 4 (para correres no teu ambiente)
1. `npm install` (na raiz). Esperado: instala sem erros.
2. `npm run typecheck`. Esperado: sem erros nos 3 pacotes. Erros aqui seriam provavelmente ajustes de tipos de React/Next: envia-mos.
3. `npm test`. Esperado: shared 29, API 95, web 88 a passar (a integração PostgreSQL fica ignorada sem `TEST_DATABASE_URL`; com ela, a API passa a 101).
4. Ver a aplicação: arrancar a API (gate da ETAPA 3) e `npm run dev --workspace @criativoao/web`, abrir `http://localhost:3000` e verificar:
   - [ ] **/** mostra a página inicial; em **390 px** (modo telemóvel do browser) aparece a barra inferior.
   - [ ] **/registo?tipo=escritor** abre com "Quero escrever" selecionado; criar conta leva a **/crao** (barra lateral verde em ecrã largo).
   - [ ] **/entrar** com password errada mostra o aviso e o foco vai para ele; com a certa entra.
   - [ ] **/conta** mostra os dados; "Terminar sessão" volta ao início; "em todos os dispositivos" pede confirmação.
   - [ ] Botão de tema alterna claro/escuro e **mantém-se ao recarregar sem "flash"**.
   - [ ] Com o sistema em modo escuro, sem escolha manual, o site abre escuro.
   - [ ] **/crao** com uma conta de leitor mostra "Esta área é para escritores".
   - [ ] **/design** abre em desenvolvimento e dá 404 em produção.
5. `npm run build --workspace @criativoao/web`. Esperado: compila sem erros (atenção a avisos sobre `useSearchParams`/Suspense).
6. (opcional) Lighthouse em **/entrar**: acessibilidade (meta ≥ 95; não prometo o valor).

## 7. Riscos conhecidos
- **R1 — IP real com proxy.** Com `API_PROXY_TARGET`, a API pode ver o IP do servidor do Next e não o do utilizador: o limite de tentativas de login ficaria **partilhado por todos** (10 falhas de qualquer pessoa bloqueariam todos durante 15 min). **Preferir subdomínios do mesmo site** em produção; se usar proxy, confirmar nos logs o IP real e ajustar `TRUST_PROXY_HOPS` **antes** de abrir ao público.
- **R2 — Cookies de terceiros.** Browsers que bloqueiem cookies impedem a sessão: a app deteta "conta criada mas sessão não ativa" e explica (testado só na lógica).
- **R3 — Versões.** Next 15/React 19/Tailwind 3.4 foram escolhidos por conhecimento, não por execução. Se `npm install` resolver versões com mudanças, os ajustes devem ser pequenos.
- **R4 — Sem página de verificação de email nem recuperação de password** (sem fornecedor de email, D12). Contas legadas sem email não conseguem entrar até haver esse fluxo.
- **R5 — Guardas só no cliente:** há um instante de "A verificar a sessão" em cada abertura de página privada (sem renderização no servidor por sessão).

## 8. Próximo passo
ETAPA 5 (sistema editorial: obras, volumes, capítulos, editor, upload, publicação) precisa primeiro de **todas** as verificações dos gates das etapas 3 e 4 no teu ambiente, porque o editor depende de o Next e da API funcionarem de verdade.
