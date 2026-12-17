"""Arabic role title for a decision maker

Revision ID: a4b5c6d7e8f9
Revises: f3a4b5c6d7e8
"""
from alembic import op
import sqlalchemy as sa

revision = "a4b5c6d7e8f9"
down_revision = "f3a4b5c6d7e8"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("decision_makers", sa.Column("role_title_ar", sa.String(200), nullable=True))


def downgrade():
    op.drop_column("decision_makers", "role_title_ar")
