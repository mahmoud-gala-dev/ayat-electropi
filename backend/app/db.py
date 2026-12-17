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
    ensure_kb_version_text()
    ensure_report_data()
    ensure_run_search_provider()
    clear_embedder_on_empty_documents()
    ensure_pgvector()


def ensure_kb_version_text() -> None:
    """Add kb_versions.text to a database created before it existed (create_all never alters)."""
    import logging

    from sqlalchemy import text

    try:
        with engine.begin() as connection:
            connection.execute(text("ALTER TABLE kb_versions ADD COLUMN text TEXT"))
    except Exception as exc:  # noqa: BLE001 - the column is already there on a fresh database
        logging.getLogger("ayat.db").debug("kb_versions.text already present: %s", exc)


def ensure_run_search_provider() -> None:
    """Add research_runs.search_provider to a database created before runs recorded it."""
    import logging

    from sqlalchemy import text

    # Each column gets its own transaction: an "already exists" on one must not skip the other.
    for statement in (
        "ALTER TABLE research_runs ADD COLUMN search_provider VARCHAR(20)",
        "ALTER TABLE research_runs ADD COLUMN search_fallback VARCHAR(40)",
    ):
        try:
            with engine.begin() as connection:
                connection.execute(text(statement))
        except Exception as exc:  # noqa: BLE001 - the column is already there
            logging.getLogger("ayat.db").debug("column already present (%s): %s", statement, exc)


def ensure_report_data() -> None:
    """Add reports.data to a database created before exports were kept in the row."""
    import logging

    from sqlalchemy import text

    column_type = "BYTEA" if engine.dialect.name == "postgresql" else "BLOB"
    try:
        with engine.begin() as connection:
            connection.execute(text(f"ALTER TABLE reports ADD COLUMN data {column_type}"))
    except Exception as exc:  # noqa: BLE001 - already present on a fresh database
        logging.getLogger("ayat.db").debug("reports.data already present: %s", exc)


def clear_embedder_on_empty_documents() -> None:
    """A document with no chunks has no embedder to name; older rows recorded the chat model here."""
    import logging

    from sqlalchemy import text

    try:
        with engine.begin() as connection:
            result = connection.execute(text(
                "UPDATE kb_documents SET embedding_model = '' "
                "WHERE (chunk_count IS NULL OR chunk_count = 0) AND embedding_model <> ''"))
        logging.getLogger("ayat.db").info("cleared a stale embedder name on %s document(s)", result.rowcount)
    except Exception as exc:  # noqa: BLE001 - the read path already hides the label
        logging.getLogger("ayat.db").debug("could not clear stale embedder names: %s", exc)


def ensure_pgvector() -> None:
    """Make the native vector column real on Postgres, and fill it from the JSON embeddings.

    The migration that adds the column never runs on a database this app builds with create_all, so
    the similarity search quietly fell back to Python. Here, idempotently: find the dimension the
    stored embeddings actually have, make the column and its ivfflat index match that dimension, and
    mirror every chunk. The dimension is read from the data, because the fallback embedder and the
    hosted one do not produce the same size.
    """
    import logging

    from sqlalchemy import text

    logger = logging.getLogger("ayat.pgvector")
    if engine.dialect.name != "postgresql":
        return
    try:
        with engine.begin() as connection:
            connection.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
            dimension = connection.execute(text(
                "SELECT jsonb_array_length(embedding::jsonb) AS d FROM kb_chunks "
                "WHERE embedding IS NOT NULL AND jsonb_typeof(embedding::jsonb) = 'array' "
                "GROUP BY 1 ORDER BY count(*) DESC LIMIT 1")).scalar()
            if not dimension:
                logger.info("pgvector ready; no embeddings to mirror yet")
                return
            current = connection.execute(text(
                "SELECT atttypmod FROM pg_attribute WHERE attrelid = 'kb_chunks'::regclass "
                "AND attname = 'embedding_vec'")).scalar()
            if current is not None and current != dimension:
                # A column built for another embedding size cannot hold these vectors.
                connection.execute(text("DROP INDEX IF EXISTS ix_kb_chunks_embedding_vec"))
                connection.execute(text("ALTER TABLE kb_chunks DROP COLUMN IF EXISTS embedding_vec"))
                current = None
            connection.execute(text(
                f"ALTER TABLE kb_chunks ADD COLUMN IF NOT EXISTS embedding_vec vector({int(dimension)})"))
            connection.execute(text(
                "CREATE INDEX IF NOT EXISTS ix_kb_chunks_embedding_vec "
                "ON kb_chunks USING ivfflat (embedding_vec vector_cosine_ops) WITH (lists = 100)"))
            filled = connection.execute(text(
                "UPDATE kb_chunks SET embedding_vec = CAST(embedding::text AS vector) "
                "WHERE embedding_vec IS NULL AND embedding IS NOT NULL "
                "AND jsonb_array_length(embedding::jsonb) = :dim"), {"dim": int(dimension)})
            logger.info("pgvector ready at %s dimensions; %s chunk vector(s) backfilled",
                        dimension, filled.rowcount)
    except Exception as exc:  # noqa: BLE001 - a database without pgvector still works on JSON embeddings
        logger.warning("pgvector unavailable, similarity search stays on JSON embeddings: %s", exc)
