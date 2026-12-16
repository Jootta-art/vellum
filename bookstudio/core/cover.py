"""Typographic fallback cover, drawn locally with PIL."""
from __future__ import annotations

import io
import re
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

W, H = 1200, 1800
CREAM = (246, 238, 223)
INK = (37, 30, 22)
GOLD = (150, 108, 54)
SOFT = (126, 111, 88)
SERIF = "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf"
SERIF_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"
SANS = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"


def _font(path: str, size: int):
    try:
        return ImageFont.truetype(path, size)
    except Exception:
        return ImageFont.load_default()


def _text_wrapped(draw, text, font, max_width):
    words = text.split()
    lines, current = [], ""
    for word in words:
        trial = f"{current} {word}".strip()
        try:
            width = draw.textlength(trial, font=font)
        except Exception:
            width = len(trial) * font.size * 0.55
        if width <= max_width or not current:
            current = trial
        else:
            lines.append(current)
            current = word
    if current:
        lines.append(current)
    return lines


def _draw_spaced(draw, xy, text, font, fill, spacing=8, anchor_center=False):
    text = text.upper()
    widths = [draw.textlength(ch, font=font) for ch in text]
    total = sum(widths) + spacing * max(0, len(text) - 1)
    x, y = xy
    if anchor_center:
        x -= total / 2
    for ch, w in zip(text, widths):
        draw.text((x, y), ch, font=font, fill=fill)
        x += w + spacing
    return total


def generate_cover(meta: dict) -> bytes | None:
    title = (meta.get("title") or "Livro sem título").strip()
    author = (meta.get("author") or "").strip()
    try:
        img = Image.new("RGB", (W, H), CREAM)
        draw = ImageDraw.Draw(img)

        # soft vignette and a warm glow from the top
        try:
            vignette = Image.radial_gradient("L").resize((W, H)).point(lambda v: int(v * 0.30))
            shade = Image.new("RGB", (W, H), (222, 204, 173))
            img = Image.composite(shade, img, vignette)
            glow = Image.radial_gradient("L").resize((W, H)).point(lambda v: int((255 - v) * 0.22))
            warm = Image.new("RGB", (W, H), (255, 249, 237))
            img = Image.composite(warm, img, glow)
        except Exception:
            pass
        draw = ImageDraw.Draw(img)

        # frame
        draw.rectangle([64, 64, W - 64, H - 64], outline=GOLD, width=2)
        draw.rectangle([82, 82, W - 82, H - 82], outline=(199, 176, 138), width=1)

        sans_small = _font(SANS, 24)
        _draw_spaced(draw, (W / 2, 150), "Vellum Studio", sans_small, GOLD, spacing=7, anchor_center=True)
        draw.line([(W / 2 - 60, 210), (W / 2 + 60, 210)], fill=GOLD, width=1)

        # title, shrinking until it fits nicely
        max_width = W - 320
        size = 92 if len(title) < 42 else 78 if len(title) < 70 else 66
        title_font = _font(SERIF_BOLD, size)
        lines = _text_wrapped(draw, title, title_font, max_width)
        while len(lines) > 5 and size > 54:
            size -= 8
            title_font = _font(SERIF_BOLD, size)
            lines = _text_wrapped(draw, title, title_font, max_width)

        line_height = int(size * 1.28)
        block_h = len(lines) * line_height
        y = H * 0.44 - block_h / 2
        for line in lines:
            w = draw.textlength(line, font=title_font)
            draw.text(((W - w) / 2, y), line, font=title_font, fill=INK)
            y += line_height

        center_y = y + 70
        draw.line([(W / 2 - 90, center_y), (W / 2 + 90, center_y)], fill=GOLD, width=1)
        draw.text((W / 2 - 6, center_y - 13), "◆", font=_font(SANS, 20), fill=GOLD)

        if author:
            author_font = _font(SANS, 30)
            author_text = author.upper()
            author_lines = _text_wrapped(draw, author_text, author_font, max_width)
            y = center_y + 54
            for line in author_lines[:2]:
                _draw_spaced(draw, (W / 2, y), line, author_font, SOFT, spacing=5, anchor_center=True)
                y += 46

        foot = _font(SANS, 20)
        _draw_spaced(draw, (W / 2, H - 150), "Epub Edition", foot, (168, 145, 110), spacing=6, anchor_center=True)

        # paper grain
        import random

        random.seed(7)
        px = img.load()
        for _ in range(9000):
            x = random.randrange(W)
            y = random.randrange(H)
            r, g, b = px[x, y]
            delta = random.randint(-5, 5)
            px[x, y] = (max(0, min(255, r + delta)), max(0, min(255, g + delta)), max(0, min(255, b + delta)))

        out = io.BytesIO()
        img.save(out, "JPEG", quality=90, optimize=True)
        return out.getvalue()
    except Exception:
        return None
