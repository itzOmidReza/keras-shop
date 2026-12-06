import uuid
from typing import Optional, List, Dict, Any
from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, or_

from app.db.session import get_db
from app.api.deps import get_optional_user, require_admin
from app.models.user import User
from app.models.coupon import Coupon
from app.models.enums import DiscountType
from app.schemas.coupon import CouponValidateRequest, CouponValidateResponse
from app.core.exceptions import DomainException

router = APIRouter(prefix="/coupons", tags=["Coupons & Discounts"])

_TOMAN = 10


def _is_valid_uuid(val: Any) -> bool:
    try:
        uuid.UUID(str(val))
        return True
    except (ValueError, TypeError, AttributeError):
        return False


def _map_coupon_to_dict(c: Coupon) -> dict:
    return {
        "id": str(c.id),
        "code": c.code,
        "type": "percent" if c.discount_type == DiscountType.PERCENTAGE else "fixed",
        "value": c.discount_value,
        "minOrder": c.min_purchase_amount_rial // _TOMAN if c.min_purchase_amount_rial else 0,
        "maxDiscount": c.max_discount_amount_rial // _TOMAN if c.max_discount_amount_rial else 0,
        "expiresAt": c.valid_until.isoformat() if c.valid_until else None,
        "usedCount": c.times_used,
        "limit": c.usage_limit or 100,
        "isActive": c.is_active,
    }


@router.post(
    "/validate",
    response_model=CouponValidateResponse,
    status_code=status.HTTP_200_OK,
    summary="Validate Coupon Code",
)
async def validate_coupon(
    payload: CouponValidateRequest,
    current_user: Optional[User] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    code = payload.code.strip().upper()
    subtotal_toman = payload.subtotal or payload.cart_total or (payload.cart_subtotal_rial // _TOMAN if payload.cart_subtotal_rial else 0)

    if subtotal_toman <= 0:
        raise DomainException(
            message="سبد خرید شما خالی است.",
            code="EMPTY_CART",
            status_code=400,
        )

    from app.services.coupon import coupon_service

    req = CouponValidateRequest(code=code, cart_subtotal_rial=subtotal_toman * _TOMAN)
    db_coupon, discount_rial = await coupon_service.validate_and_calculate(db, req)
    discount_toman = int(discount_rial // _TOMAN)

    return CouponValidateResponse(
        valid=True,
        code=db_coupon.code,
        discountAmount=discount_toman,
        discountPercent=db_coupon.discount_value if db_coupon.discount_type == DiscountType.PERCENTAGE else None,
        message="کد تخفیف با موفقیت اعمال شد.",
    )


@router.get(
    "",
    response_model=List[dict],
    status_code=status.HTTP_200_OK,
    summary="List all coupons",
)
async def list_coupons(
    db: AsyncSession = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    stmt = select(Coupon).order_by(Coupon.created_at.desc())
    res = await db.execute(stmt)
    coupons = res.scalars().all()
    return [_map_coupon_to_dict(c) for c in coupons]


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    summary="Create Coupon",
)
async def create_coupon(
    payload: Dict[str, Any],
    db: AsyncSession = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    code = (payload.get("code") or "").strip().upper()
    if not code:
        raise DomainException(message="کد کوپن الزامی است.", code="CODE_REQUIRED", status_code=400)

    existing = await db.execute(select(Coupon).where(Coupon.code == code))
    if existing.scalar_one_or_none():
        raise DomainException(message="کوپن با این کد قبلاً ثبت شده است.", code="COUPON_EXISTS", status_code=400)

    is_percent = payload.get("type") == "percent"
    val = int(payload.get("value") or 10)
    min_order = int(payload.get("minOrder") or 0)
    max_disc = int(payload.get("maxDiscount") or 0)
    limit = int(payload.get("limit") or 100)

    from datetime import datetime, timezone
    valid_until = None
    raw_exp = payload.get("expiresAt") or payload.get("valid_until")
    if raw_exp and isinstance(raw_exp, str):
        try:
            valid_until = datetime.fromisoformat(raw_exp.replace("Z", "+00:00"))
        except ValueError:
            pass

    coupon = Coupon(
        code=code,
        discount_type=DiscountType.PERCENTAGE if is_percent else DiscountType.FIXED_TOMAN,
        discount_value=val,
        min_purchase_amount_rial=min_order * _TOMAN,
        max_discount_amount_rial=max_disc * _TOMAN if max_disc else None,
        usage_limit=limit,
        times_used=0,
        valid_until=valid_until,
        is_active=True,
    )
    db.add(coupon)
    await db.commit()
    await db.refresh(coupon)
    return _map_coupon_to_dict(coupon)


@router.patch(
    "/{coupon_id}/toggle",
    status_code=status.HTTP_200_OK,
    summary="Toggle Coupon Active State",
)
async def toggle_coupon(
    coupon_id: str,
    db: AsyncSession = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    conditions = [Coupon.code == coupon_id]
    if _is_valid_uuid(coupon_id):
        conditions.append(Coupon.id == coupon_id)
    res = await db.execute(select(Coupon).where(or_(*conditions)))
    coupon = res.scalar_one_or_none()
    if not coupon:
        raise DomainException(message="کوپن یافت نشد.", code="NOT_FOUND", status_code=404)

    coupon.is_active = not coupon.is_active
    await db.commit()
    await db.refresh(coupon)
    return _map_coupon_to_dict(coupon)


@router.delete(
    "/{coupon_id}",
    status_code=status.HTTP_200_OK,
    summary="Delete Coupon",
)
async def delete_coupon(
    coupon_id: str,
    db: AsyncSession = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    conditions = [Coupon.code == coupon_id]
    if _is_valid_uuid(coupon_id):
        conditions.append(Coupon.id == coupon_id)
    res = await db.execute(select(Coupon).where(or_(*conditions)))
    coupon = res.scalar_one_or_none()
    if coupon:
        await db.delete(coupon)
        await db.commit()
    return {"success": True, "message": "کد تخفیف با موفقیت حذف شد."}