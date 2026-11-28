# 06 — Armazenamento de ficheiros (Cloudflare R2)

**Estado:** desenho. Sem credenciais, o upload devolve 503; **não há upload simulado**. Nada é guardado no disco do servidor nem como binário na BD (`assets` guarda só metadados).

## Buckets
| Bucket | Conteúdo | Acesso |
|---|---|---|
| `criativoao-public` | capas, banners, avatares | Leitura pública por domínio próprio (`media.<domínio>`) com cache longo; chaves imutáveis (hash no nome) |
| `criativoao-private` | imagens de capítulos e (futuro) páginas de banda desenhada | **Sem acesso público.** Leitura só por URL assinada (TTL `R2_SIGNED_URL_TTL_SECONDS`, 2 h) emitida pela API depois de verificar acesso |

A separação existe porque **imagens de capítulos pagos não podem ter URL pública** (04 §3). A BD impõe-no: `CHECK (purpose IN ('chapter_image','chapter_page')) = (visibility = 'private')`.

## Chaves de objeto
```
public : covers/{workId}/{assetId}-{hash8}.webp      banners/{userId}/{assetId}.webp     avatars/{userId}/{assetId}.webp
private: works/{workId}/chapters/{chapterId}/{assetId}.webp      (variantes: .../{assetId}@1200.webp, @640.webp)
```
Organização por obra e capítulo como pedido. O nome do ficheiro original **nunca** entra na chave (evita injeção de caminhos).

## Fluxo de upload v1 (D4: através da API)
1. `POST /uploads/images` (multipart). A API verifica sessão, permissão (autor da obra para capas/imagens de capítulo) e *rate limit*.
2. Limites antes de processar: tamanho ≤ `UPLOAD_MAX_BYTES` (10 MiB), tipo anunciado ∈ lista, corpo lido em *stream* com teto.
3. **Deteção real do tipo por *magic bytes*** (ignora extensão e `Content-Type` do cliente); só JPEG/PNG/WebP/AVIF. **SVG e GIF animado fora.**
4. Decodificação com biblioteca de imagem; rejeita se pixels > `UPLOAD_MAX_PIXELS` (anti *decompression bomb*); **recodifica** (remove EXIF/GPS e *payloads* embutidos), gera variantes.
5. Escreve no R2 com as credenciais do servidor; cria `assets` (`pending` → `ready` após escrita confirmada com `HEAD`).
6. Devolve `assetId`. O texto do capítulo guarda **`assetId`**, nunca URL; a URL (pública ou assinada) é resolvida ao ler.

**Porquê não URL pré-assinada direta já:** com `PUT` direto ao R2 a API não vê o ficheiro antes de ele existir; teria de o descarregar para validar, e o utilizador poderia carregar o que quisesse até à limpeza. Para imagens de leitura (≤10 MiB) passar pela API é mais simples e mais seguro. A pré-assinatura entra quando houver páginas grandes de Webtoon/Mangá (ETAPA futura), com `confirm` que revalida o objeto.

## Ciclo de vida
- `pending` com mais de 1 h → job apaga o objeto (upload interrompido).
- Um `asset` sem referência em `chapter_assets`, `works.cover_asset_id`, `user_profiles.avatar_asset_id` ou `author_profiles.banner_asset_id` passa a `orphaned` e é apagado após 7 dias de graça.
- Substituir capa/avatar/banner marca o anterior como órfão.
- Apagar obra (lógica) mantém ficheiros; eliminação definitiva só por job com registo.

## Segurança
Credenciais só no servidor (`R2_*`), com âmbito mínimo nos dois buckets e sem permissão de administração do bucket. O frontend nunca recebe chaves. CORS do bucket público só para `GET` do domínio do site. Cabeçalhos: `X-Content-Type-Options: nosniff`, `Content-Disposition` adequado.

## Otimização
WebP/AVIF, variantes por largura, `loading="lazy"`, `width/height` nos nós de imagem (evita saltos de layout), cache imutável no bucket público. Custo: R2 tem escalão gratuito e sem taxas de saída (a confirmar nas condições atuais).

## Risco residual
URL assinada partilhada funciona até expirar. Mitigação futura: *Worker* na frente do bucket privado a validar a sessão.
