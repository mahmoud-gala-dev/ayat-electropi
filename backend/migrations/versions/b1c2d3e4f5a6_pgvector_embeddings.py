"""add pgvector embeddings for knowledge chunks

Adds a native ``vector(768)`` column plus an ivfflat index when the database is PostgreSQL with
the pgvector extension available. The portable JSON ``embedding`` column stays authoritative for
SQLite/offline use; this column is what production retrieval uses.

Revision ID: b1c2d3e4f5a6
Revises: a767d38484e4
"""
from alembic import op

revision = "b1c2d3e4f5a6"
down_revision = "a767d38484e4"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return
    try:
        op.execute("CREATE EXTENSION IF NOT EXISTS vector")
        op.execute("ALTER TABLE kb_chunks ADD COLUMN IF NOT EXISTS embedding_vec vector(768)")
        op.execute(
            "CREATE INDEX IF NOT EXISTS ix_kb_chunks_embedding_vec "
            "ON kb_chunks USING ivfflat (embedding_vec vector_cosine_ops) WITH (lists = 100)"
        )
    except Exception:  # noqa: BLE001 - the portable JSON embeddings keep retrieval working
        import logging

        logging.getLogger("ayat.migrations").warning(
            "pgvector is not available on this database; retrieval falls back to portable cosine ranking"
        )


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return
    op.execute("DROP INDEX IF EXISTS ix_kb_chunks_embedding_vec")
    op.execute("ALTER TABLE kb_chunks DROP COLUMN IF EXISTS embedding_vec")
