#!/usr/bin/env python3
"""
build-munh-manifest.py — gera um manifesto verificável da obra legada MUNH.

Só lê ficheiros (não altera nada). Usa apenas a biblioteca standard.
Uso:  python3 build-munh-manifest.py <pasta assets/novels/MUNH> > munh.manifest.json

Objetivo: provar, antes e depois da migração, que os 10 capítulos, as imagens, os
títulos e a ordem foram preservados. O manifesto regista:
  - SHA-256 e tamanho de cada ficheiro de origem;
  - título (<title>, <h1>), data e tempo de leitura de cada capítulo;
  - título/ordem/data no índice (index.html);
  - nº de palavras e SHA-256 do texto visível (normalizado) do corpo do capítulo,
    para comparar com o texto importado;
  - ANOMALIAS detetadas nos originais (não são corrigidas: ficam documentadas).
"""
import hashlib
import html
import json
import re
import struct
import sys
import unicodedata
from html.parser import HTMLParser
from pathlib import Path


def sha256_file(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


def read_text(p: Path) -> str:
    return p.read_bytes().decode("utf-8", errors="replace").replace("\r\n", "\n")


def norm_text(s: str) -> str:
    s = unicodedata.normalize("NFC", html.unescape(s))
    return re.sub(r"\s+", " ", s).strip()


class BodyExtractor(HTMLParser):
    """Extrai texto visível do 1.º elemento com class 'conteudo-capitulo' (o mais exterior)."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.depth = 0
        self.active = False
        self.start_depth = 0
        self.parts = []
        self.tags = []
        self.nested_content_divs = 0
        self.images = []
        self.skip = 0

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        cls = (a.get("class") or "").split()
        if tag == "div":
            self.depth += 1
            if "conteudo-capitulo" in cls:
                if not self.active:
                    self.active = True
                    self.start_depth = self.depth
                else:
                    self.nested_content_divs += 1
        if self.active:
            self.tags.append(tag)
            if tag in ("script", "style"):
                self.skip += 1
            if tag == "img" and a.get("src"):
                self.images.append(a["src"])
            if tag in ("p", "br", "h1", "h2", "h3", "h", "li", "blockquote"):
                self.parts.append("\n")

    def handle_endtag(self, tag):
        if self.active and tag in ("script", "style") and self.skip:
            self.skip -= 1
        if tag == "div":
            if self.active and self.depth == self.start_depth:
                self.active = False
            self.depth -= 1

    def handle_data(self, data):
        if self.active and not self.skip:
            self.parts.append(data)


def png_jpeg_size(p: Path):
    b = p.read_bytes()
    if b[:8] == b"\x89PNG\r\n\x1a\n":
        w, h = struct.unpack(">II", b[16:24])
        return "image/png", w, h
    if b[:2] == b"\xff\xd8":
        i = 2
        while i < len(b):
            if b[i] != 0xFF:
                i += 1
                continue
            m = b[i + 1]
            if m in (0xC0, 0xC1, 0xC2):
                h, w = struct.unpack(">HH", b[i + 5:i + 9])
                return "image/jpeg", w, h
            seg = struct.unpack(">H", b[i + 2:i + 4])[0]
            i += 2 + seg
    return "unknown", None, None


def main(folder: str):
    root = Path(folder)
    idx_path = root / "index.html"
    idx = read_text(idx_path)

    # Índice: <li class="capitulo-item" data-data=...><a href=capitulo-N.html><span numero><span titulo>
    index_entries = {}
    for m in re.finditer(
        r'<li class="capitulo-item"[^>]*data-data="([^"]*)"[^>]*>\s*<a href="([^"]+)">\s*'
        r'<span class="numero">([^<]*)</span>\s*<span class="titulo">([^<]*)</span>',
        idx,
    ):
        data, href, num, titulo = m.groups()
        index_entries[href] = {"index_number": num.strip(), "index_title": html.unescape(titulo), "index_date": data}

    # Ficheiros de capítulos (inclui "capítulo-0" cujo nome vem mangled no zip: 'cap#U00edtulo-0.html')
    chapter_files = []
    for f in sorted(root.glob("*.html")):
        if f.name == "index.html":
            continue
        n = re.search(r"-(\d+)\.html$", f.name)
        if n:
            chapter_files.append((int(n.group(1)), f))
    chapter_files.sort()

    chapters = []
    for num, f in chapter_files:
        t = read_text(f)
        title_tag = re.search(r"<title>(.*?)</title>", t, re.S)
        h1 = re.search(r'<div class="cabecalho-capitulo">.*?<h1>(.*?)</h1>', t, re.S)
        date = re.search(r"Publicado em:\s*(\d{2}/\d{2}/\d{4})", t)
        mins = re.search(r"Tempo de leitura:\s*(\d+)\s*min", t)
        author = re.search(r"Autor:\s*([^<]+)<", t)
        ex = BodyExtractor()
        ex.feed(t)
        text = norm_text("".join(ex.parts))
        std_name = f"capitulo-{num}.html"
        entry = index_entries.get(std_name)
        title_clean = html.unescape(title_tag.group(1)).strip() if title_tag else None
        h1_clean = html.unescape(h1.group(1)).strip() if h1 else None
        anomalies = []
        if h1_clean and title_clean and not title_clean.startswith(h1_clean):
            anomalies.append(f"h1 visível ('{h1_clean}') difere do <title> ('{title_clean}')")
        if entry is None:
            anomalies.append("não consta na lista de capítulos do index.html da obra")
        else:
            short = re.sub(r"^Capítulo\s*\d+\s*[:–—-]\s*", "", title_clean or "")
            short = re.sub(r"\s*-\s*Monstros que Usam Nomes Humanos.*$", "", short).strip()
            if short and entry["index_title"].strip() not in short and short not in entry["index_title"]:
                anomalies.append(f"título no índice ('{entry['index_title'].strip()}') difere do título do ficheiro ('{short}')")
        if ex.nested_content_divs:
            anomalies.append(f"{ex.nested_content_divs} div(s) 'conteudo-capitulo' aninhado(s) (duplicação de markup)")
        if "h" in set(ex.tags):
            anomalies.append("usa a tag inexistente <h> no corpo (títulos/separadores '***')")
        if re.search(r"[\U0001F300-\U0001FAFF]", title_clean or ""):
            anomalies.append("emoji no título")
        if not ex.images:
            pass  # capítulos sem imagens incorporadas é o caso normal aqui
        chapters.append(
            {
                "order": num,
                "source_file": f.name,
                "source_sha256": sha256_file(f),
                "source_bytes": f.stat().st_size,
                "title_tag": title_clean,
                "h1_visible": h1_clean,
                "published_at_legacy": date.group(1) if date else None,
                "reading_minutes_legacy": int(mins.group(1)) if mins else None,
                "author_legacy": author.group(1).strip().rstrip(".") if author else None,
                "index": entry,
                "inline_images": ex.images,
                "body_word_count": len(text.split()),
                "body_text_sha256": hashlib.sha256(text.encode("utf-8")).hexdigest(),
                "anomalies": anomalies,
            }
        )

    # Imagens
    referenced = set(re.findall(r'<img[^>]+src="([^"]+)"', idx))
    for c in chapters:
        referenced.update(c["inline_images"])
    images = []
    for f in sorted(list(root.glob("*.png")) + list(root.glob("*.jpg")) + list(root.glob("*.jpeg"))):
        mime, w, h = png_jpeg_size(f)
        images.append(
            {
                "file": f.name,
                "sha256": sha256_file(f),
                "bytes": f.stat().st_size,
                "mime": mime,
                "width": w,
                "height": h,
                "referenced_by_pages": f.name in referenced,
            }
        )

    title = re.search(r"<h1[^>]*>\s*(?!Criativo)(.*?)</h1>", idx, re.S)
    manifest = {
        "legacy_system": "site_repo",
        "work_legacy_id": "MUNH",
        "work_title": html.unescape(title.group(1)).strip() if title else None,
        "index_sha256": sha256_file(idx_path),
        "chapter_count": len(chapters),
        "chapters_listed_in_index": len(index_entries),
        "chapters": chapters,
        "images": images,
        "notes": [
            "Anomalias são registadas, NÃO corrigidas: a migração preserva o conteúdo original.",
            "No zip, o ficheiro do capítulo 0 aparece como 'cap#U00edtulo-0.html' (nome com 'í' mal codificado); no repositório original é 'capítulo-0.html'.",
        ],
    }
    json.dump(manifest, sys.stdout, ensure_ascii=False, indent=2)
    print()


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print(__doc__)
        sys.exit(2)
    main(sys.argv[1])
