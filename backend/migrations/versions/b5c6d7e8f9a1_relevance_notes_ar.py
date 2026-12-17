"""Arabic relevance note for a decision maker

Revision ID: b5c6d7e8f9a1
Revises: a4b5c6d7e8f9
"""
from alembic import op
import sqlalchemy as sa

revision = "b5c6d7e8f9a1"
down_revision = "a4b5c6d7e8f9"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("decision_makers", sa.Column("relevance_notes_ar", sa.Text(), nullable=True))


def downgrade():
    op.drop_column("decision_makers", "relevance_notes_ar")
