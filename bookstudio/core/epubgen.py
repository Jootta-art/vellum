"""EPUB generation and shared chapter rendering."""
from __future__ import annotations

import html
import mimetypes
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path

from ebooklib import epub

BOOK_CSS = """@charset "utf-8";
@font-face {
  font-family: "Fraunces Vellum";
  src: url("../fonts/fraunces.woff2") format("woff2");
  font-weight: 100 900;
  font-style: normal;
  font-display: swap;
}
@font-face {
  font-family: "Fraunces Vellum";
  src: url("../fonts/fraunces-italic.woff2") format("woff2");
  font-weight: 100 900;
  font-style: italic;
  font-display: swap;
}
html { font-size: 100%; }
body {
  margin: 0; padding: 0;
  background: #fffdf8;
  color: #27221b;
  font-family: "Iowan Old Style", "Palatino Linotype", "Book Antiqua", Georgia, serif;
  font-size: 1em;
  line-height: 1.7;
  text-align: justify;
  -webkit-hyphens: auto; hyphens: auto;
  word-wrap: break-word;
}
.chapter { margin: 0; padding: 0 0.2em; }
.chapter-head { text-align: center; margin: 0 0 2.2em; page-break-after: avoid; break-after: avoid; }
.chapter-ornament {
  display: block; width: 2.4em; height: 1px; margin: 2.4em auto 1.4em;
  background: currentColor; opacity: .32; border: 0;
}
.chapter-kicker {
  font-family: "Fraunces Vellum", Georgia, serif;
  font-size: .62em; letter-spacing: .32em; text-transform: uppercase;
  opacity: .55; text-indent: 0; margin: 0 0 .9em;
}
.chapter-title {
  font-family: "Fraunces Vellum", Georgia, serif;
  font-weight: 600; font-size: 1.85em; line-height: 1.18;
  text-align: center; text-indent: 0; margin: 0 auto .6em;
  max-width: 26em; letter-spacing: -.012em;
}
p { margin: 0 0 .82em; text-indent: 1.35em; orphans: 2; widows: 2; }
p.first { text-indent: 0; }
p.first::first-letter {
  float: left; font-family: "Fraunces Vellum", Georgia, serif;
  font-size: 3.5em; line-height: .78; font-weight: 600;
  padding: .06em .1em 0 0; color: #8a5a26;
}
h1, h2, h3, h4 {
  font-family: "Fraunces Vellum", Georgia, serif;
  font-weight: 600; line-height: 1.25; text-align: left;
  text-indent: 0; page-break-after: avoid; break-after: avoid;
}
h2 { font-size: 1.32em; margin: 2em 0 .8em; }
h3 { font-size: 1.12em; margin: 1.6em 0 .6em; }
h4 { font-size: 1em; margin: 1.4em 0 .5em; }
blockquote {
  margin: 1.4em 1.6em; padding: .2em 0 .2em 1.1em;
  border-left: 2px solid #d8c39c; color: #4a4136; font-style: italic;
}
blockquote p { text-indent: 0; }
ul, ol { margin: 1em 0 1em 1.4em; padding: 0; text-align: left; }
li { margin: .35em 0; }
a { color: #8a5a26; text-decoration: underline; text-decoration-color: #d9c29a; }
img, svg { max-width: 100%; height: auto; }
img.vellum-img { display: block; height: auto; }
figure.illus { margin: 1.8em 0; padding: 0; text-align: center; page-break-inside: avoid; break-inside: avoid; max-width: 100%; }
figure.illus img { display: block; margin: 0 auto; border-radius: 2px; }
figure.illus img.vellum-img { margin-left: 0; margin-right: 0; }
figcaption { font-size: .8em; opacity: .7; margin-top: .6em; text-align: center; }
hr { border: 0; text-align: center; margin: 2em auto; }
hr::after { content: "◆"; font-size: .6em; letter-spacing: .8em; color: #b08a4f; }
table { border-collapse: collapse; width: 100%; margin: 1.4em 0; font-size: .92em; }
td, th { border-bottom: 1px solid #e4d9c6; padding: .45em .6em; text-align: left; }
th { font-weight: 600; }
code, pre { font-family: "SFMono-Regular", Menlo, Consolas, monospace; font-size: .86em; }
pre { background: #f4efe5; padding: 1em; overflow-x: auto; text-align: left; white-space: pre-wrap; }
.titlepage { text-align: center; padding-top: 18%; }
.titlepage .tp-rule { width: 3em; height: 1px; background: #b08a4f; margin: 2em auto; }
.titlepage h1 {
  font-family: "Fraunces Vellum", Georgia, serif;
  font-size: 2.4em; line-height: 1.15; text-align: center; margin: 0 1em;
}
.titlepage .tp-author { font-size: 1.05em; letter-spacing: .18em; text-transform: uppercase; opacity: .6; margin-top: 1.6em; }
.titlepage .tp-pub { font-size: .75em; letter-spacing: .22em; text-transform: uppercase; opacity: .4; margin-top: 4em; }
"""


def render_chapter_fragment(title: str, body: str, *, kicker: str | None = None) -> str:
    title_html = html.escape(title or "Capítulo")
    kick = f'<p class="chapter-kicker">{html.escape(kicker)}</p>' if kicker else ""
    body = body or ""
    body = re.sub(r"<p(\s[^>]*)?>", lambda m: "<p class=\"first\"" + (m.group(1) or "") + ">", body, count=1)
    return (
        '<section class="chapter">'
        '<header class="chapter-head">'
        '<hr class="chapter-ornament"/>'
        f"{kick}"
        f'<h1 class="chapter-title">{title_html}</h1>'
        "</header>"
        f"{body}"
        "</section>"
    )


def chapter_document(title: str, body: str, lang: str, css_href: str = "../styles/book.css") -> str:
    fragment = render_chapter_fragment(title, body)
    fragment = fragment.replace('src="assets/', 'src="../assets/')
    return (
        '<?xml version="1.0" encoding="utf-8"?>\n'
        "<!DOCTYPE html>\n"
        f'<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="{html.escape(lang or "pt")}" lang="{html.escape(lang or "pt")}">\n'
        "<head>\n"
        '<meta charset="utf-8"/>\n'
        f"<title>{html.escape(title)}</title>\n"
        f'<link rel="stylesheet" type="text/css" href="{css_href}"/>\n'
        "</head>\n<body>\n"
        f"{fragment}\n"
        "</body>\n</html>"
    )


def title_page(meta: dict) -> str:
    title = html.escape(meta.get("title") or "Livro")
    author = html.escape(meta.get("author") or "")
    lang = html.escape(meta.get("language") or "pt")
    return (
        '<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n'
        f'<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="{lang}">\n'
        "<head><meta charset=\"utf-8\"/><title>"
        + html.escape(meta.get("title") or "Livro")
        + '</title><link rel="stylesheet" type="text/css" href="styles/book.css"/></head>\n'
        '<body><section class="titlepage">'
        f"<h1>{title}</h1>"
        '<div class="tp-rule"></div>'
        + (f'<p class="tp-author">{author}</p>' if author else "")
        + '<p class="tp-pub">Vellum Studio</p>'
        "</section></body></html>"
    )


def _mime(name: str) -> str:
    mime, _ = mimetypes.guess_type(name)
    if mime and mime.startswith("image/"):
        return mime
    return "image/jpeg"


def build_epub(
    meta: dict,
    chapters: list[dict],
    out_path: Path,
    *,
    assets_dir: Path | None = None,
    cover_path: Path | None = None,
    include_title_page: bool = True,
) -> Path:
    language = (meta.get("language") or "pt").replace("_", "-")
    book = epub.EpubBook()
    book.set_identifier(f"urn:uuid:{uuid.uuid4()}")
    book.set_title(meta.get("title") or "Livro sem título")
    book.set_language(language)
    author = (meta.get("author") or "").strip()
    if author:
        book.add_author(author)
    if meta.get("description"):
        book.add_metadata("DC", "description", meta["description"])
    if meta.get("publisher"):
        book.add_metadata("DC", "publisher", meta["publisher"])
    for subject in meta.get("subjects") or []:
        book.add_metadata("DC", "subject", subject)
    book.add_metadata("DC", "date", datetime.now(timezone.utc).strftime("%Y-%m-%d"))

    css = epub.EpubItem(
        uid="book-style",
        file_name="styles/book.css",
        media_type="text/css",
        content=BOOK_CSS.encode("utf-8"),
    )
    book.add_item(css)

    fonts_dir = Path(__file__).resolve().parent.parent / "web" / "assets" / "fonts"
    for src, fname in (
        ("fraunces-latin-wght-normal.woff2", "fraunces.woff2"),
        ("fraunces-latin-wght-italic.woff2", "fraunces-italic.woff2"),
    ):
        path = fonts_dir / src
        if path.is_file():
            book.add_item(epub.EpubItem(
                uid=f"font-{fname}", file_name=f"fonts/{fname}",
                media_type="font/woff2", content=path.read_bytes(),
            ))

    if assets_dir and assets_dir.is_dir():
        used = set()
        for path in sorted(assets_dir.iterdir()):
            if not path.is_file() or path.name in used:
                continue
            used.add(path.name)
            book.add_item(epub.EpubItem(
                uid=f"img-{path.stem}-{len(used)}",
                file_name=f"assets/{path.name}",
                media_type=_mime(path.name),
                content=path.read_bytes(),
            ))

    spine: list = []
    if cover_path and cover_path.is_file():
        try:
            book.set_cover("cover.jpg", cover_path.read_bytes())
            spine.append("cover")
        except Exception:
            pass

    if include_title_page:
        tp = epub.EpubHtml(title=meta.get("title") or "Rosto", file_name="titlepage.xhtml", lang=language)
        tp.content = title_page(meta)
        tp.add_item(css)
        book.add_item(tp)
        spine.append(tp)

    epub_chapters = []
    for idx, chapter in enumerate(chapters):
        title = (chapter.get("title") or f"Capítulo {idx + 1}").strip()
        item = epub.EpubHtml(title=title, file_name=f"text/ch{idx + 1:03d}.xhtml", lang=language)
        item.content = chapter_document(title, chapter.get("html", ""), language)
        item.add_item(css)
        book.add_item(item)
        epub_chapters.append(item)
        spine.append(item)

    book.toc = tuple(epub_chapters)
    book.add_item(epub.EpubNcx())
    book.add_item(epub.EpubNav())
    if "nav" not in [s[0] if isinstance(s, tuple) else s for s in spine]:
        spine.append(("nav", "no"))
    book.spine = spine
    out_path.parent.mkdir(parents=True, exist_ok=True)
    epub.write_epub(str(out_path), book, {})
    return out_path


def slugify(value: str, fallback: str = "livro") -> str:
    value = (value or "").strip().lower()
    value = re.sub(r"[^\wÀ-ÖØ-öø-ÿ\s-]", "", value)
    value = re.sub(r"[\s_]+", "-", value).strip("-")
    value = re.sub(r"-{2,}", "-", value)
    return value[:70] or fallback
