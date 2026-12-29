from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.services.shipping import (
    DEFAULT_FREE_SHIPPING_THRESHOLD_TOMAN,
    calculate_shipping_fee_toman,
    get_shipping_config,
)

router = APIRouter(prefix="/shipping", tags=["Shipping"])


class ShippingCalcRequest(BaseModel):
    province: str = Field(default="", description="Destination province")
    city: str = Field(default="", description="Destination city")
    subtotal_toman: int = Field(default=0, ge=0, description="Cart subtotal in Toman")


class ShippingQuote(BaseModel):
    method: str
    title: str
    cost_toman: int
    eta_days: str


class ShippingCalcResponse(BaseModel):
    quotes: list[ShippingQuote]
    free_shipping_enabled: bool = False
    free_shipping_threshold_toman: int = DEFAULT_FREE_SHIPPING_THRESHOLD_TOMAN


@router.post(
    "/calculate",
    response_model=ShippingCalcResponse,
    status_code=status.HTTP_200_OK,
    summary="Calculate available shipping methods for a destination/subtotal",
)
async def calculate_shipping(
    payload: ShippingCalcRequest,
    db: AsyncSession = Depends(get_db),
) -> ShippingCalcResponse:
    cfg = await get_shipping_config(db)
    computed_cost = calculate_shipping_fee_toman(
        subtotal_toman=payload.subtotal_toman,
        shipping_cost_toman=cfg["shipping_cost_toman"],
        free_shipping_enabled=cfg["free_shipping_enabled"],
        free_shipping_threshold_toman=cfg["free_shipping_threshold_toman"],
    )

    quotes = [
        ShippingQuote(
            method="pishtaz",
            title="پست پیشتاز کشوری",
            cost_toman=computed_cost,
            eta_days="۲ تا ۴ روز کاری",
        ),
    ]

    if computed_cost == 0 and cfg["free_shipping_enabled"]:
        quotes.append(
            ShippingQuote(
                method="free",
                title="ارسال رایگان",
                cost_toman=0,
                eta_days="۲ تا ۴ روز کاری",
            )
        )

    return ShippingCalcResponse(
        quotes=quotes,
        free_shipping_enabled=cfg["free_shipping_enabled"],
        free_shipping_threshold_toman=cfg["free_shipping_threshold_toman"],
    )