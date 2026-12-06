"""security_fixes_and_inventory_accounting

Revision ID: 284b6777568c
Revises: 710074a9108b
Create Date: 2026-12-06 11:50:49.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "284b6777568c"
down_revision: Union[str, None] = "710074a9108b"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "product_images",
        sa.Column("product_id", postgresql.UUID(as_uuid=False), nullable=False),
        sa.Column("variant_id", postgresql.UUID(as_uuid=False), nullable=True),
        sa.Column("color_slug", sa.String(length=80), nullable=True),
        sa.Column("url", sa.String(length=500), nullable=False),
        sa.Column("is_primary", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column("id", postgresql.UUID(as_uuid=False), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["product_id"], ["products.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["variant_id"], ["product_variants.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_product_images_product_id"), "product_images", ["product_id"], unique=False)
    op.create_index(op.f("ix_product_images_variant_id"), "product_images", ["variant_id"], unique=False)
    op.create_index(op.f("ix_product_images_color_slug"), "product_images", ["color_slug"], unique=False)

    op.create_table(
        "inventory_movements",
        sa.Column("variant_id", postgresql.UUID(as_uuid=False), nullable=False),
        sa.Column("delta", sa.Integer(), nullable=False),
        sa.Column("reason", sa.String(length=30), nullable=False),
        sa.Column("order_id", postgresql.UUID(as_uuid=False), nullable=True),
        sa.Column("actor_user_id", postgresql.UUID(as_uuid=False), nullable=True),
        sa.Column("note", sa.String(length=255), nullable=True),
        sa.Column("id", postgresql.UUID(as_uuid=False), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["variant_id"], ["product_variants.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["order_id"], ["orders.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["actor_user_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_inventory_movements_variant_id"), "inventory_movements", ["variant_id"], unique=False)
    op.create_index(op.f("ix_inventory_movements_reason"), "inventory_movements", ["reason"], unique=False)
    op.create_index(op.f("ix_inventory_movements_order_id"), "inventory_movements", ["order_id"], unique=False)

    op.add_column("product_variants", sa.Column("cost_price_rial", sa.BigInteger(), nullable=True))
    op.create_unique_constraint("uq_product_variant_color_size", "product_variants", ["product_id", "color", "size"])

    payment_status_enum = postgresql.ENUM("PENDING", "PAID", "FAILED", "REFUNDED", name="payment_status_enum", create_type=False)
    op.add_column("orders", sa.Column("payment_status", payment_status_enum, nullable=False, server_default="PENDING"))
    op.create_index(op.f("ix_orders_payment_status"), "orders", ["payment_status"], unique=False)
    op.add_column("orders", sa.Column("sales_channel", sa.String(length=30), nullable=False, server_default="online"))
    op.create_index(op.f("ix_orders_sales_channel"), "orders", ["sales_channel"], unique=False)
    op.alter_column("orders", "province", existing_type=sa.String(length=50), nullable=True)
    op.alter_column("orders", "city", existing_type=sa.String(length=50), nullable=True)
    op.alter_column("orders", "postal_address", existing_type=sa.String(length=500), nullable=True)
    op.alter_column("orders", "postal_code", existing_type=sa.String(length=10), nullable=True)

    op.add_column("order_items", sa.Column("cost_price_rial", sa.BigInteger(), nullable=True))


def downgrade() -> None:
    op.drop_column("order_items", "cost_price_rial")

    op.alter_column("orders", "postal_code", existing_type=sa.String(length=10), nullable=False)
    op.alter_column("orders", "postal_address", existing_type=sa.String(length=500), nullable=False)
    op.alter_column("orders", "city", existing_type=sa.String(length=50), nullable=False)
    op.alter_column("orders", "province", existing_type=sa.String(length=50), nullable=False)
    op.drop_index(op.f("ix_orders_sales_channel"), table_name="orders")
    op.drop_column("orders", "sales_channel")
    op.drop_index(op.f("ix_orders_payment_status"), table_name="orders")
    op.drop_column("orders", "payment_status")

    op.drop_constraint("uq_product_variant_color_size", "product_variants", type_="unique")
    op.drop_column("product_variants", "cost_price_rial")

    op.drop_index(op.f("ix_inventory_movements_order_id"), table_name="inventory_movements")
    op.drop_index(op.f("ix_inventory_movements_reason"), table_name="inventory_movements")
    op.drop_index(op.f("ix_inventory_movements_variant_id"), table_name="inventory_movements")
    op.drop_table("inventory_movements")

    op.drop_index(op.f("ix_product_images_color_slug"), table_name="product_images")
    op.drop_index(op.f("ix_product_images_variant_id"), table_name="product_images")
    op.drop_index(op.f("ix_product_images_product_id"), table_name="product_images")
    op.drop_table("product_images")
