from typing import Any, Dict, Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.settings import SiteSetting

_TOMAN = 10

DEFAULT_SHIPPING_COST_TOMAN = 65_000
DEFAULT_FREE_SHIPPING_ENABLED = False
DEFAULT_FREE_SHIPPING_THRESHOLD_TOMAN = 1_500_000


def parse_shipping_config(raw_cfg: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    """
    Normalizes the persisted `SiteSetting(key="shipping").value` JSON object.
    Supports legacy `standardCost` only as a fallback when `flatShippingFee` is absent.
    """
    cfg = raw_cfg if isinstance(raw_cfg, dict) else {}

    raw_cost = cfg.get("flatShippingFee")
    if raw_cost is None:
        raw_cost = cfg.get("shippingCost")
    if raw_cost is None:
        raw_cost = cfg.get("standardCost", DEFAULT_SHIPPING_COST_TOMAN)

    raw_threshold = cfg.get("freeShippingThreshold", DEFAULT_FREE_SHIPPING_THRESHOLD_TOMAN)
    raw_enabled = cfg.get("freeShippingEnabled", DEFAULT_FREE_SHIPPING_ENABLED)

    return {
        "shipping_cost_toman": max(0, int(raw_cost)),
        "free_shipping_enabled": bool(raw_enabled),
        "free_shipping_threshold_toman": max(0, int(raw_threshold)),
    }


async def get_shipping_config(db: AsyncSession) -> Dict[str, Any]:
    """Reads live shipping configuration from PostgreSQL `site_settings`."""
    res = await db.execute(select(SiteSetting).where(SiteSetting.key == "shipping"))
    record = res.scalar_one_or_none()
    return parse_shipping_config(record.value if record else None)


def calculate_shipping_fee_toman(
    subtotal_toman: int,
    shipping_cost_toman: int,
    free_shipping_enabled: bool,
    free_shipping_threshold_toman: int,
) -> int:
    """
    Single source of truth for postal shipping calculation:
    - If free shipping is enabled AND subtotal >= threshold -> 0
    - Otherwise -> shipping_cost_toman
    """
    if free_shipping_enabled and int(subtotal_toman) >= int(free_shipping_threshold_toman):
        return 0
    return max(0, int(shipping_cost_toman))


def calculate_shipping_fee_rial(subtotal_rial: int, cfg: Dict[str, Any]) -> int:
    """Calculates shipping fee in Rial from a normalized shipping config dict."""
    subtotal_toman = max(0, int(subtotal_rial)) // _TOMAN
    fee_toman = calculate_shipping_fee_toman(
        subtotal_toman=subtotal_toman,
        shipping_cost_toman=cfg["shipping_cost_toman"],
        free_shipping_enabled=cfg["free_shipping_enabled"],
        free_shipping_threshold_toman=cfg["free_shipping_threshold_toman"],
    )
    return fee_toman * _TOMAN
