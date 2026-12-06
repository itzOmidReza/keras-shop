# Central model registry for SQLAlchemy metadata.
# Alembic autogenerate and Base.metadata rely on this file importing every
# model module and association table in the application.

from app.db.base import Base
from app.models.enums import (
    UserRole,
    OrderStatus,
    PaymentStatus,
    PaymentProvider,
    FulfillmentType,
    DiscountType,
)
from app.models.user import User, Address
from app.models.product import Category, Product, ProductVariant, ProductImage
from app.models.coupon import Coupon
from app.models.order import Order, OrderItem, PaymentTransaction, InventoryMovement
from app.models.otp import OTPCode
from app.models.settings import SiteSetting
from app.models.taxonomy import (
    CustomColor,
    CustomSize,
    TaxonomyCategory,
    TaxonomyBrand,
    TaxonomySeason,
)
from app.models.review import ProductReview
from app.models.article import JournalArticle
from app.models.campaign import Campaign, campaign_products, campaign_categories
from app.models.lookbook import StyleLookbook

__all__ = [
    "Base",
    "UserRole",
    "OrderStatus",
    "PaymentStatus",
    "PaymentProvider",
    "FulfillmentType",
    "DiscountType",
    "User",
    "Address",
    "Category",
    "Product",
    "ProductVariant",
    "ProductImage",
    "Coupon",
    "Order",
    "OrderItem",
    "InventoryMovement",
    "PaymentTransaction",
    "OTPCode",
    "SiteSetting",
    "CustomColor",
    "CustomSize",
    "TaxonomyCategory",
    "TaxonomyBrand",
    "TaxonomySeason",
    "ProductReview",
    "JournalArticle",
    "Campaign",
    "campaign_products",
    "campaign_categories",
    "StyleLookbook",
]