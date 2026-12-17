"""FastAPI application entry point."""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from .config import settings
from .db import SessionLocal, init_db
from .security import enforce_demo_read_only
from .routers import admin, auth, companies, exports, insights, kb, research
from .pipeline import reconcile_runs
from .seed import seed_all

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    db = SessionLocal()
    try:
        seed_all(db)
        enforced = enforce_demo_read_only(db)
        if enforced:
            logging.getLogger("ayat.startup").info("demo account set to the read-only viewer role")
        fixed = reconcile_runs(db)
        if fixed:
            logging.getLogger("ayat.startup").info("finalized %s interrupted research run(s)", fixed)
    finally:
        db.close()
    yield


app = FastAPI(
    title="Ayat ElectroPi API",
    version=settings.app_version,
    description="From Company Intelligence to Sales Opportunities",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_origin_regex=r"^(file://|app://|http://localhost(:\d+)?|http://127\.0\.0\.1(:\d+)?)$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition"],
)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(Exception)
async def unhandled_exception(request: Request, exc: Exception):  # pragma: no cover - safety net
    logging.getLogger("ayat").exception("unhandled error on %s", request.url.path)
    return JSONResponse(status_code=500, content={"detail": "Internal server error"})


for router in (auth.router, research.router, companies.router, kb.router, insights.router, exports.router, admin.router):
    app.include_router(router)


_frontend = settings.frontend_dist
if _frontend:
    import pathlib as _pathlib

    _dist = _pathlib.Path(_frontend)
    if _dist.exists():
        # Mounted last so every /api route keeps priority; "/" serves the web app itself.
        app.mount("/", StaticFiles(directory=str(_dist), html=True), name="frontend")


@app.get("/")
def root():
    return {
        "app": settings.app_name,
        "version": settings.app_version,
        "tagline": "From Company Intelligence to Sales Opportunities",
        "docs": "/docs",
        "health": "/api/health",
        "web_app": "served from this service" if _frontend else "served separately",
    }
