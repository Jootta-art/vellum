"""Vellum Studio — FastAPI application."""
from __future__ import annotations

import logging
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from core.jobs import JOBS_DIR, create_export, get_job, load_jobs

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("vellum")

BASE = Path(__file__).resolve().parent
WEB = BASE / "web"

app = FastAPI(title="Vellum Studio", docs_url=None, redoc_url=None)


@app.on_event("startup")
def _startup():
    load_jobs()


def _job_or_404(job_id: str) -> dict:
    job = get_job(job_id)
    if not job:
        raise HTTPException(404, "Livro não encontrado.")
    return job


@app.get("/api/health")
def health():
    return {"ok": True, "version": "1.0"}


@app.get("/api/jobs/{job_id}/download")
def download(job_id: str):
    job = _job_or_404(job_id)
    if job.get("status") != "done":
        raise HTTPException(409, "O EPUB ainda não está pronto.")
    name = job.get("download_name") or "livro.epub"
    path = JOBS_DIR / job_id / name
    if not path.is_file():
        raise HTTPException(404, "EPUB não encontrado.")
    return FileResponse(
        path,
        media_type="application/epub+zip",
        filename=name,
        headers={"Cache-Control": "no-store"},
    )


@app.post("/api/export")
async def export(payload: dict):
    try:
        job_id = create_export(payload)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    except Exception as exc:  # noqa: BLE001
        log.exception("export failed")
        raise HTTPException(500, "Não foi possível gerar o EPUB.") from exc
    job = get_job(job_id) or {}
    return {
        "id": job_id,
        "download_url": f"/api/jobs/{job_id}/download",
        "title": (job.get("meta") or {}).get("title", ""),
        "stats": job.get("stats"),
    }


app.mount("/", StaticFiles(directory=str(WEB), html=True), name="web")


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="127.0.0.1", port=8000, log_level="info")
