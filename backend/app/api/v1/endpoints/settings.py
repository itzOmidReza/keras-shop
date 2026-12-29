from typing import Optional
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.api.deps import require_admin
from app.models.user import User
from app.models.settings import SiteSetting
from app.schemas.settings import (
    SiteSettingsResponse,
    SiteBrandingSettings,
    SiteContactSettings,
    SiteShippingSettings,
    SiteCheckoutRules,
    SiteSocialSettings,
    SiteIntegrationsSettings,
    SiteHomeHeroSettings,
    ShippingSettingsResponse,
    ShippingSettingsUpdateRequest,
)
from app.services.shipping import get_shipping_config
from sqlalchemy.orm.attributes import flag_modified

router = APIRouter(tags=["Site Settings"])


@router.get(
    "/settings/shipping",
    response_model=ShippingSettingsResponse,
    status_code=status.HTTP_200_OK,
    summary="Get Public Shipping Cost & Free-Shipping Threshold Settings",
)
async def get_public_shipping_settings(db: AsyncSession = Depends(get_db)):
    cfg = await get_shipping_config(db)
    return ShippingSettingsResponse(
        shippingCost=cfg["shipping_cost_toman"],
        freeShippingEnabled=cfg["free_shipping_enabled"],
        freeShippingThreshold=cfg["free_shipping_threshold_toman"],
    )


@router.get(
    "/admin/settings/shipping",
    response_model=ShippingSettingsResponse,
    status_code=status.HTTP_200_OK,
    summary="Get Admin Shipping Settings",
)
async def get_admin_shipping_settings(
    db: AsyncSession = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    cfg = await get_shipping_config(db)
    return ShippingSettingsResponse(
        shippingCost=cfg["shipping_cost_toman"],
        freeShippingEnabled=cfg["free_shipping_enabled"],
        freeShippingThreshold=cfg["free_shipping_threshold_toman"],
    )


@router.patch(
    "/admin/settings/shipping",
    response_model=ShippingSettingsResponse,
    status_code=status.HTTP_200_OK,
    summary="Update Shipping Cost & Free-Shipping Threshold Settings",
)
async def update_admin_shipping_settings(
    payload: ShippingSettingsUpdateRequest,
    db: AsyncSession = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    res = await db.execute(select(SiteSetting).where(SiteSetting.key == "shipping"))
    record = res.scalar_one_or_none()
    current_val = dict(record.value or {}) if record and isinstance(record.value, dict) else {}

    if payload.shippingCost is not None:
        current_val["flatShippingFee"] = int(payload.shippingCost)
    if payload.freeShippingEnabled is not None:
        current_val["freeShippingEnabled"] = bool(payload.freeShippingEnabled)
    if payload.freeShippingThreshold is not None:
        current_val["freeShippingThreshold"] = int(payload.freeShippingThreshold)

    # Validate merged shipping payload against canonical schema
    validated = SiteShippingSettings(**current_val)
    if not record:
        record = SiteSetting(key="shipping", value=validated.model_dump())
        db.add(record)
    else:
        record.value = validated.model_dump()
        flag_modified(record, "value")

    await db.commit()
    return await get_public_shipping_settings(db)


@router.get(
    "/settings",
    response_model=SiteSettingsResponse,
    status_code=status.HTTP_200_OK,
    summary="Get Site & Storefront Settings",
)
async def get_site_settings(db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(SiteSetting))
    records = res.scalars().all()

    settings_dict = {}
    for r in records:
        settings_dict[r.key] = r.value

    resp = SiteSettingsResponse()
    if "branding" in settings_dict:
        resp.branding = SiteBrandingSettings(**settings_dict["branding"])
    if "contact" in settings_dict:
        resp.contact = SiteContactSettings(**settings_dict["contact"])
    if "shipping" in settings_dict:
        resp.shipping = SiteShippingSettings(**settings_dict["shipping"])
    if "checkoutRules" in settings_dict:
        resp.checkoutRules = SiteCheckoutRules(**settings_dict["checkoutRules"])
    if "social" in settings_dict:
        resp.social = SiteSocialSettings(**settings_dict["social"])
    if "integrations" in settings_dict:
        resp.integrations = SiteIntegrationsSettings(**settings_dict["integrations"])
    if "homeHero" in settings_dict:
        resp.homeHero = SiteHomeHeroSettings(**settings_dict["homeHero"])

    resp.updatedAt = datetime.now(timezone.utc).isoformat()
    return resp


@router.put(
    "/settings",
    response_model=SiteSettingsResponse,
    status_code=status.HTTP_200_OK,
    summary="Update Site Settings",
)
async def update_site_settings(
    payload: dict,
    db: AsyncSession = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    for key, value in payload.items():
        if isinstance(value, dict):
            res = await db.execute(select(SiteSetting).where(SiteSetting.key == key))
            record = res.scalar_one_or_none()
            current_val = dict(record.value or {}) if record and isinstance(record.value, dict) else {}
            current_val.update(value)
            if key == "shipping":
                # Validate and keep shipping keys normalized
                if "shippingCost" in value and "flatShippingFee" not in value:
                    current_val["flatShippingFee"] = value["shippingCost"]
                current_val.pop("shippingCost", None)
                current_val = SiteShippingSettings(**current_val).model_dump()
            if not record:
                record = SiteSetting(key=key, value=current_val)
                db.add(record)
            else:
                record.value = current_val
                flag_modified(record, "value")

    await db.commit()
    return await get_site_settings(db)

