"""Arabic stage detail

Revision ID: f3a4b5c6d7e8
Revises: e2f3a4b5c6d7
"""
from alembic import op
import sqlalchemy as sa

revision = "f3a4b5c6d7e8"
down_revision = "e2f3a4b5c6d7"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("research_stages", sa.Column("detail_ar", sa.Text(), nullable=True))


def downgrade():
    op.drop_column("research_stages", "detail_ar")
