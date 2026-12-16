"""Job storage and writer export helpers."""
from __future__ import annotations

import base64
import hashlib
import io
import json
import logging
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path

from PIL import Image

from .cover import generate_cover
from .epubgen import build_epub, slugify
from .htmlutil import sanitize_editor_html, word_count

log = logging.getLogger("vellum.jobs")

BASE = Path(__file__).resolve().parent.parent
JOBS_DIR = BASE / "data" / "jobs"
JOBS_DIR.mkdir(parents=True, exist_ok=True)

JOBS: dict[str, dict] = {}


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _public(job: dict) -> dict:
    return {k: v for k, v in job.items() if not k.startswith("_") and k not in ("source_path",)}


def _persist(job: dict):
    try:
        path = JOBS_DIR / job["id"] / "job.json"
        data = _public(job)
        tmp = path.with_suffix(".tmp")
        tmp.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
        tmp.replace(path)
    except Exception:
        pass


def _write_book(job: dict, book: dict):
    path = JOBS_DIR / job["id"] / "book.json"
    payload = {
        "meta": book["meta"],
        "chapters": book["chapters"],
        "warnings": book.get("warnings", []),
        "source": book.get("source", ""),
        "ocr_pages": book.get("ocr_pages", 0),
    }
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    tmp.replace(path)


def load_jobs():
    for path in sorted(JOBS_DIR.glob("*/job.json"), key=lambda p: p.stat().st_mtime, reverse=True):
        try:
            job = json.loads(path.read_text(encoding="utf-8"))
            if job.get("status") != "done":
                job["status"] = "error"
                job["error"] = "A exportação foi interrompida."
            JOBS[job["id"]] = job
        except Exception:
            continue


# --------------------------------------------------------------------------- #
# Asset store
# --------------------------------------------------------------------------- #
class AssetStore:
    def __init__(self, folder: Path):
        self.folder = folder
        self.folder.mkdir(parents=True, exist_ok=True)
        self._by_hash: dict[str, str] = {}

    def save(self, data: bytes, name: str) -> str:
        if not data:
            raise ValueError("empty asset")
        digest = hashlib.sha1(data).hexdigest()
        if digest in self._by_hash:
            return self._by_hash[digest]
        ext = Path(name).suffix.lower().lstrip(".") or "jpg"
        if ext in ("jpeg", "jpg"):
            ext = "jpg"
        safe = re.sub(r"[^a-zA-Z0-9_-]", "", Path(name).stem)[:28] or "imagem"
        filename = f"{safe}-{digest[:8]}.{ext}"
        out = self.folder / filename
        if ext in ("jpg", "png", "webp", "gif"):
            data = _optimise_image(data, ext) or data
        out.write_bytes(data)
        rel = f"assets/{filename}"
        self._by_hash[digest] = rel
        return rel


def _optimise_image(data: bytes, ext: str) -> bytes | None:
    try:
        img = Image.open(io.BytesIO(data))
        img.load()
        if img.width < 40 or img.height < 40:
            return None
        max_w, max_h = 1800, 2600
        if img.width > max_w or img.height > max_h or len(data) > 1_400_000:
            img.thumbnail((max_w, max_h), Image.LANCZOS)
            out = io.BytesIO()
            if img.mode in ("RGBA", "LA", "P") and ext == "png":
                img.save(out, "PNG", optimize=True)
            else:
                img.convert("RGB").save(out, "JPEG", quality=86, optimize=True)
                return out.getvalue()
            return out.getvalue()
    except Exception:
        return None
    return None


def _save_cover(job_dir: Path, data: bytes | None) -> Path | None:
    if not data:
        return None
    try:
        from PIL import Image

        img = Image.open(io.BytesIO(data))
        img.load()
        if img.mode in ("RGBA", "LA", "P"):
            img = img.convert("RGBA")
            bg = Image.new("RGB", img.size, (255, 255, 255))
            bg.paste(img, mask=img.split()[-1])
            img = bg
        else:
            img = img.convert("RGB")
        img.thumbnail((1400, 2100), Image.LANCZOS)
        out = job_dir / "cover.jpg"
        img.save(out, "JPEG", quality=88, optimize=True)
        return out
    except Exception:
        return None


def _stats(chapters: list[dict], job_dir: Path) -> dict:
    words = sum(word_count(re.sub(r"<[^>]+>", " ", c.get("html", ""))) for c in chapters)
    images = len(list((job_dir / "assets").glob("*"))) if (job_dir / "assets").is_dir() else 0
    return {
        "chapters": len(chapters),
        "words": words,
        "reading_minutes": max(1, round(words / 220)),
        "images": images,
    }


def create_export(payload: dict) -> str:
    meta_in = payload.get("meta") or {}
    chapters_in = payload.get("chapters") or []
    if not isinstance(chapters_in, list) or not chapters_in:
        raise ValueError("O livro precisa ter pelo menos um capítulo.")
    if len(chapters_in) > 400:
        raise ValueError("Limite de 400 capítulos por livro.")

    job_id = uuid.uuid4().hex[:12]
    job_dir = JOBS_DIR / job_id
    job_dir.mkdir(parents=True, exist_ok=True)
    store = AssetStore(job_dir / "assets")

    chapters = []
    for i, chapter in enumerate(chapters_in):
        title = str(chapter.get("title") or f"Capítulo {i + 1}").strip()[:200]
        html = str(chapter.get("html") or "")
        if len(html) > 4_000_000:
            raise ValueError("Um capítulo excede o tamanho máximo permitido.")
        clean_html = sanitize_editor_html(html, store.save)
        chapters.append({"title": title or f"Capítulo {i + 1}", "html": clean_html})

    cover_path = None
    cover_data = payload.get("cover") or ""
    if isinstance(cover_data, str) and cover_data.startswith("data:image/"):
        try:
            raw = base64.b64decode(cover_data.split(",", 1)[1])
            cover_path = _save_cover(job_dir, raw)
        except Exception:
            cover_path = None

    meta = {
        "title": str(meta_in.get("title") or "Livro sem título")[:200],
        "author": str(meta_in.get("author") or "")[:160],
        "language": str(meta_in.get("language") or "pt")[:12],
        "description": str(meta_in.get("description") or "")[:4000],
        "publisher": "Vellum Studio",
        "subjects": [],
    }
    if cover_path is None:
        cover_path = _save_cover(job_dir, generate_cover(meta))
    filename = slugify(meta["title"]) + ".epub"
    build_epub(
        meta,
        chapters,
        job_dir / filename,
        assets_dir=job_dir / "assets",
        cover_path=cover_path,
    )
    stats = _stats(chapters, job_dir)
    stats["pages"] = None
    job = {
        "id": job_id,
        "status": "done",
        "stage": "Pronto",
        "progress": 100,
        "filename": filename,
        "source_kind": "writer",
        "created_at": _now(),
        "updated_at": _now(),
        "meta": meta,
        "chapters": chapters,
        "warnings": [],
        "stats": stats,
        "download_name": filename,
    }
    JOBS[job_id] = job
    _write_book(job, {"meta": meta, "chapters": chapters, "warnings": [], "source": "writer"})
    _persist(job)
    return job_id


def get_job(job_id: str) -> dict | None:
    job = JOBS.get(job_id)
    return _public(job) if job else None
