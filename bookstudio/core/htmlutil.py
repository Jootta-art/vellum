"""HTML helpers for the writer export pipeline."""
from __future__ import annotations

import html
import re
from pathlib import Path

from bs4 import BeautifulSoup, NavigableString, Tag

ALLOWED_TAGS = {
    "p", "div", "br", "hr", "h1", "h2", "h3", "h4", "h5", "h6",
    "strong", "b", "em", "i", "u", "s", "strike", "del", "ins",
    "sub", "sup", "blockquote", "ul", "ol", "li", "a", "img",
    "figure", "figcaption", "table", "thead", "tbody", "tfoot",
    "tr", "td", "th", "span", "small", "big", "center", "section",
    "article", "code", "pre", "q", "cite", "dl", "dt", "dd",
}
DROP_TAGS = {
    "script", "style", "iframe", "object", "embed", "link", "meta",
    "title", "head", "nav", "svg", "form", "input", "button", "video",
    "audio", "source", "map", "area", "noscript",
}
BLOCK_TAGS = {
    "p", "div", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote",
    "ul", "ol", "li", "figure", "figcaption", "table", "thead",
    "tbody", "tfoot", "tr", "td", "th", "pre", "section", "article",
    "dl", "dt", "dd", "hr",
}
ATTRS = {
    "a": {"href", "title"},
    "img": {"src", "alt", "title", "class", "data-vw", "data-vx", "data-vmt", "data-vmb"},
    "figure": {"class"},
    "td": {"colspan", "rowspan"},
    "th": {"colspan", "rowspan"},
    "ol": {"start"},
}


def _img_pos_style(tag, raw_style: str) -> str:
    """Posição exata da imagem (editor): valida data-v* e devolve style seguro."""

    def num(value, default):
        try:
            return float(value)
        except (TypeError, ValueError):
            return default

    w = num(tag.get("data-vw"), float("nan"))
    x = num(tag.get("data-vx"), 0.0)
    mt = num(tag.get("data-vmt"), float("nan"))
    mb = num(tag.get("data-vmb"), float("nan"))
    if not any(v == v for v in (w, mt, mb)):  # nenhum dado válido: tenta o style antigo
        def grab(prop, unit):
            m = re.search(prop + r"\s*:\s*([0-9.]+)\s*" + unit, raw_style or "")
            return float(m.group(1)) if m else float("nan")

        w, x, mt, mb = grab("width", "%"), grab("margin-left", "%"), grab("margin-top", "px"), grab("margin-bottom", "px")
        if mt != mt:
            e = grab("margin-top", "em")
            mt = e * 16 if e == e else e
        if mb != mb:
            e = grab("margin-bottom", "em")
            mb = e * 16 if e == e else e
        if not any(v == v for v in (w, mt, mb)):
            return ""
    w = min(100, max(10, round(w if w == w else 100)))
    x = min(100 - w, max(0, round(x if x == x else 0)))
    mt = min(300, max(0, round(mt if mt == mt else 20)))
    mb = min(300, max(0, round(mb if mb == mb else 20)))
    tag["data-vw"], tag["data-vx"] = str(w), str(x)
    tag["data-vmt"], tag["data-vmb"] = str(mt), str(mb)
    return (
        f"width:{w}%;margin-left:{x}%;margin-right:0;"
        f"margin-top:{mt}px;margin-bottom:{mb}px;max-width:none;"
    )
def norm_space(text: str) -> str:
    return re.sub(r"\s+", " ", text.replace("\u00a0", " ")).strip()


def word_count(text: str) -> int:
    return len(re.findall(r"[\wÀ-ÖØ-öø-ÿ'’-]+", text or ""))


def _resolve_image(src: str, base_dir: Path) -> Path | None:
    if not src:
        return None
    src = src.split("#")[0].split("?")[0]
    if src.startswith("file:"):
        p = Path(src[5:])
    elif src.startswith("/"):
        p = Path(src)
    else:
        p = (base_dir / src).resolve()
    try:
        if p.is_file():
            return p
    except OSError:
        return None
    return None


def _process_image(src: str, save_asset) -> str | None:
    """save_asset(bytes, suggested_name) -> stored relative path ('assets/x.jpg')."""
    if not src:
        return None
    if src.startswith("assets/"):
        return src
    if src.startswith("data:image/"):
        try:
            header, b64 = src.split(",", 1)
            import base64

            raw = base64.b64decode(b64)
            ext = "png" if "png" in header else "jpg"
            return save_asset(raw, f"inline.{ext}")
        except Exception:
            return None
    path = _resolve_image(src, Path.cwd())
    if not path:
        return None
    try:
        return save_asset(path.read_bytes(), path.name)
    except Exception:
        return None


def prepare_fragment(
    fragment: str,
    *,
    base_dir: Path | None = None,
    save_asset=None,
) -> tuple[list[str], set[str]]:
    """Clean an HTML fragment and return (block_html_list, warnings)."""
    warnings: set[str] = set()
    soup = BeautifulSoup(f"<div id='__wrap'>{fragment}</div>", "lxml")
    wrap = soup.find(id="__wrap")
    if wrap is None:
        return [], warnings

    for tag in wrap.find_all(list(DROP_TAGS)):
        tag.decompose()

    for tag in wrap.find_all(True):
        if tag.name not in ALLOWED_TAGS:
            tag.unwrap()

    # Normalise common inline aliases.
    for old, new in (("b", "strong"), ("i", "em"), ("strike", "s"), ("del", "s")):
        for tag in wrap.find_all(old):
            tag.name = new
    for tag in wrap.find_all(["small", "big", "center", "section", "article"]):
        tag.unwrap()

    # Divs that only wrap block content become transparent; the rest become p.
    for div in wrap.find_all("div"):
        if div.find(BLOCK_TAGS, recursive=False):
            div.unwrap()
        else:
            div.name = "p"

    for tag in wrap.find_all(True):
        allowed = ATTRS.get(tag.name, set())
        raw_style = tag.get("style", "") if tag.name == "img" else ""
        keep = {}
        for key, value in list(tag.attrs.items()):
            if key not in allowed:
                continue
            if isinstance(value, list):
                value = " ".join(value)
            keep[key] = value
        tag.attrs = keep

        if tag.name == "figure":
            cls = [c for c in (keep.get("class") or "").split() if c == "illus"]
            if cls:
                tag["class"] = " ".join(cls)
            elif "class" in tag.attrs:
                del tag.attrs["class"]

        if tag.name == "img":
            pos_style = _img_pos_style(tag, raw_style if isinstance(raw_style, str) else "")
            if pos_style:
                tag["style"] = pos_style
                tag["class"] = "vellum-img"
            else:
                cls = [c for c in (keep.get("class") or "").split() if c == "vellum-img"]
                if cls:
                    tag["class"] = "vellum-img"
                elif "class" in tag.attrs:
                    del tag.attrs["class"]
            src = keep.get("src", "")
            stored = None
            if save_asset and src:
                stored = _process_image(src, save_asset)
            if not stored and base_dir is not None:
                path = _resolve_image(src, base_dir)
                if path and save_asset:
                    stored = save_asset(path.read_bytes(), path.name)
            if stored:
                tag["src"] = stored
            else:
                warnings.add("Algumas imagens não puderam ser recuperadas.")
                tag.decompose()

        if tag.name == "a":
            href = (keep.get("href") or "").strip()
            if not href.lower().startswith(("http://", "https://", "mailto:", "tel:")):
                tag.unwrap()

    # Collapse useless empty paragraphs, keep hr and media.
    for tag in wrap.find_all("p"):
        if not tag.get_text(strip=True) and not tag.find(["img", "br", "hr"]):
            tag.decompose()

    blocks: list[str] = []

    def emit(node):
        if isinstance(node, NavigableString):
            text = norm_space(str(node))
            if text:
                p = soup.new_tag("p")
                p.string = text
                blocks.append(str(p))
            return
        if not isinstance(node, Tag):
            return
        if node.name == "img":
            alt = html.escape(node.get("alt", "") or "")
            extra = ""
            if node.get("class"):
                extra += f' class="{html.escape(" ".join(node.get("class")))}"'
            if node.get("style"):
                extra += f' style="{html.escape(node.get("style"), quote=True)}"'
            blocks.append(
                f'<figure class="illus"><img src="{node.get("src", "")}" alt="{alt}"{extra}/></figure>'
            )
            return
        if node.name in BLOCK_TAGS:
            inner = node.decode_contents(formatter="html")
            if node.name == "p":
                if node.find(["img"]) and not node.get_text(strip=True):
                    blocks.append(f'<figure class="illus">{inner}</figure>')
                else:
                    blocks.append(str(node))
            else:
                blocks.append(str(node))
            return
        for child in node.children:
            emit(child)

    for child in list(wrap.children):
        emit(child)
    wrap.decompose()
    return blocks, warnings


def clean_chapter_body(html_body: str) -> str:
    blocks, _ = prepare_fragment(html_body)
    return "\n".join(blocks)


def sanitize_editor_html(html_body: str, save_asset) -> str:
    blocks, _ = prepare_fragment(html_body, save_asset=save_asset)
    return "\n".join(blocks)
