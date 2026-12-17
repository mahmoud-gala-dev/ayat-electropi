"""Arabic text for each claim

Revision ID: d1e2f3a4b5c6
Revises: c2d3e4f5a6b7
"""
from alembic import op
import sqlalchemy as sa

revision = "d1e2f3a4b5c6"
down_revision = "c2d3e4f5a6b7"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("claims", sa.Column("statement_ar", sa.Text(), nullable=True))


def downgrade():
    op.drop_column("claims", "statement_ar")
