"""Arabic rationale for each match

Revision ID: e2f3a4b5c6d7
Revises: d1e2f3a4b5c6
"""
from alembic import op
import sqlalchemy as sa

revision = "e2f3a4b5c6d7"
down_revision = "d1e2f3a4b5c6"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("matches", sa.Column("rationale_ar", sa.Text(), nullable=True))


def downgrade():
    op.drop_column("matches", "rationale_ar")
