"""widen research run status so completed_with_warnings fits

Postgres enforces the varchar length, so a run finishing with warnings failed to commit and stayed
"running" at 90 percent. SQLite never enforced it, which is why the tests did not catch it.

Revision ID: c2d3e4f5a6b7
Revises: b1c2d3e4f5a6
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "c2d3e4f5a6b7"
down_revision = "b1c2d3e4f5a6"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("research_runs") as batch:
        batch.alter_column("status", type_=sa.String(40), existing_type=sa.String(20), existing_nullable=False)


def downgrade() -> None:
    with op.batch_alter_table("research_runs") as batch:
        batch.alter_column("status", type_=sa.String(20), existing_type=sa.String(40), existing_nullable=False)
