"""harden_payment_transaction_constraints

Revision ID: a1b2c3d4e5f6
Revises: 284b6777568c
Create Date: 2026-12-28 20:40:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = "a1b2c3d4e5f6"
down_revision: Union[str, None] = "284b6777568c"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("ALTER TYPE payment_provider_enum ADD VALUE IF NOT EXISTS 'SEP'")
    op.create_index(
        "ix_payment_transactions_ref_id",
        "payment_transactions",
        ["ref_id"],
        unique=True,
    )
    op.create_index(
        "uq_payment_transactions_one_pending_per_order",
        "payment_transactions",
        ["order_id"],
        unique=True,
        postgresql_where=sa.text("status = 'PENDING'"),
    )


def downgrade() -> None:
    op.drop_index(
        "uq_payment_transactions_one_pending_per_order",
        table_name="payment_transactions",
    )
    op.drop_index(
        "ix_payment_transactions_ref_id",
        table_name="payment_transactions",
    )
