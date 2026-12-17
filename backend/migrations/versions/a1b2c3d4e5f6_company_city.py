"""City on the company record, for the opportunities map

Revision ID: a1b2c3d4e5f6
Revises: f3a4b5c6d7e8
"""
from alembic import op
import sqlalchemy as sa

revision = "a1b2c3d4e5f6"
down_revision = "f3a4b5c6d7e8"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("companies", sa.Column("city", sa.String(length=120), nullable=True, server_default=""))


def downgrade():
    op.drop_column("companies", "city")
