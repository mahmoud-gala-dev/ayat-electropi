"""Database engine, session factory and metadata."""
from __future__ import annotations

import pathlib
from typing import Iterator

from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

from .config import settings


def _build_engine():
    url = settings.database_url
    kwargs: dict = {"pool_pre_ping": True, "future": True}
    if url.startswith("sqlite"):
        path = url.replace("sqlite:///", "", 1)
        if path and path != ":memory:":
            pathlib.Path(path).parent.mkdir(parents=True, exist_ok=True)
        kwargs["connect_args"] = {"check_same_thread": False}
    else:
        kwargs.update({"pool_size": 5, "max_overflow": 5})
    return create_engine(url, **kwargs)


engine = _build_engine()
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)
Base = declarative_base()


def get_db() -> Iterator:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    from . import models  # noqa: F401  (register metadata)

    settings.ensure_dirs()
    Base.metadata.create_all(bind=engine)
    ensure_pgvector()


def ensure_pgvector() -> None:
    """Make the native vector column real on Postgres, and fill it from the JSON embeddings.

    The migration adds the column and the ivfflat index, but this app builds its schema with
    create_all, so the column can be missing on a deployed database and the similarity search then
    quietly falls back to Python. Doing it here, idempotently, means the vector index is there
    whenever the database supports it.
    """
    import logging

    from sqlalchemy import text

    logger = logging.getLogger("ayat.pgvector")
    if engine.dialect.name != "postgresql":
        return
    try:
        with engine.begin() as connection:
            connection.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
            connection.execute(text("ALTER TABLE kb_chunks ADD COLUMN IF NOT EXISTS embedding_vec vector(768)"))
            connection.execute(text(
                "CREATE INDEX IF NOT EXISTS ix_kb_chunks_embedding_vec "
                "ON kb_chunks USING ivfflat (embedding_vec vector_cosine_ops) WITH (lists = 100)"))
            # Mirror any chunk that only has the JSON embedding, so the index has something to hold.
            filled = connection.execute(text(
                "UPDATE kb_chunks SET embedding_vec = CAST(embedding::text AS vector) "
                "WHERE embedding_vec IS NULL AND embedding IS NOT NULL "
                "AND jsonb_typeof(embedding::jsonb) = 'array' AND jsonb_array_length(embedding::jsonb) = 768"))
            logger.info("pgvector ready; %s chunk vector(s) backfilled", filled.rowcount)
    except Exception as exc:  # noqa: BLE001 - a database without pgvector still works on JSON embeddings
        logger.warning("pgvector unavailable, similarity search stays on JSON embeddings: %s", exc)
