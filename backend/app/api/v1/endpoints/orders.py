import uuid
import math
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Union
from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy import select, or_, func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload
from sqlalchemy.orm.attributes import flag_modified

from app.core.config import settings
from app.core.exceptions import DomainException
from app.db.session import get_db
from app.api.deps import get_current_user, get_optional_current_user, require_admin
from app.models.enums import OrderStatus, UserRole
from app.models.order import Order, OrderItem, InventoryMovement
from app.models.user import User
from app.models.product import Product, ProductVariant
from app.models.settings import SiteSetting
from app.services.coupon import coupon_service
from app.schemas.order import (
    OrderCreateRequest,
    OrderResponse,
    PaymentInitResponse,
    OrderReceiptResponse,
    TrackOrderResponse,
    TrackOrderRequest,
    CartItemSchema,
    ShippingAddressSchema,
    TrackingEventSchema,
    OrderStatusCounts,
    PaginatedOrdersResponse,
    OrderDeskStatusUpdateRequest,
    OrderDeskTrackingUpdateRequest,
    ManualOrderCreateRequest,
)
from app.services.order import order_service

router = APIRouter(prefix="/orders", tags=["Orders & Payments"])

_TOMAN = 10


def _is_valid_uuid(val: str) -> bool:
    try:
        uuid.UUID(str(val))
        return True
    except (ValueError, AttributeError, TypeError):
        return False


def _order_lookup_filter(identifier: str):
    if _is_valid_uuid(identifier):
        return or_(Order.order_number == identifier, Order.id == identifier)
    return Order.order_number == identifier


def _build_receipt_response(order: Order) -> OrderReceiptResponse:
    items = []
    for it in order.items:
        items.append(
            CartItemSchema(
                id=str(it.id),
                productId=it.product_id or 1,
                variantId=1,
                title=it.product_title,
                slug=it.product_slug or "product",
                size=it.size or "Free",
                color=it.color,
                price=int(it.unit_price_rial // _TOMAN),
                quantity=it.quantity,
                maxStock=10,
                image=it.image or "",
            )
        )

    shipping_addr = ShippingAddressSchema(
        fullName=order.customer_name,
        phoneNumber=order.phone_number,
        province=order.province,
        city=order.city,
        postalCode=order.postal_code,
        exactAddress=order.postal_address,
        buildingNumber=order.building_number,
        unit=order.unit,
        notes=order.notes,
    )

    return OrderReceiptResponse(
        orderNumber=order.order_number,
        items=items,
        shippingAddress=shipping_addr,
        shippingMethod=order.shipping_method,
        paymentMethod=order.payment_method,
        subtotal=int(order.subtotal_amount_rial // _TOMAN),
        discount=int(order.discount_amount_rial // _TOMAN),
        shippingCost=int(order.shipping_cost_rial // _TOMAN),
        finalTotal=int(order.total_amount_rial // _TOMAN),
        paymentStatus="completed" if order.status == OrderStatus.PROCESSING else "pending",
        createdAt=order.created_at.isoformat() if order.created_at else datetime.now(timezone.utc).isoformat(),
        estimatedDelivery=order.estimated_delivery or "۲ تا ۴ روز کاری آینده",
    )


def _build_tracking_response(order: Order) -> TrackOrderResponse:
    timeline_items = order.timeline or [
        {
            "status": "registered",
            "title": "ثبت و تأیید سفارش",
            "description": "سفارش با موفقیت در سامانه کراس ثبت شد.",
            "timestamp": "۱۴۰۵/۰۷/۱۰ - ۱۰:۱۵",
            "location": "سامانه مرکزی کراس",
            "completed": True,
        },
        {
            "status": "processing",
            "title": "بسته‌بندی و کنترل کیفیت",
            "description": "اقلام سفارش بررسی کیفی شده و در جعبه اختصاصی قرار گرفتند.",
            "timestamp": "۱۴۰۵/۰۷/۱۱ - ۱۴:۳۰",
            "location": "آتلیه کراس تهران",
            "completed": order.status in (OrderStatus.PROCESSING, OrderStatus.SHIPPED, OrderStatus.DELIVERED),
        },
        {
            "status": "handed_over",
            "title": "تحویل به ناوگان پست",
            "description": "مرسوله تحویل باجه پستی شد و بارکد صادر گردید.",
            "timestamp": "۱۴۰۵/۰۷/۱۲ - ۰۹:۰۰",
            "location": "مرکز مبادلات پست تهران",
            "completed": order.status in (OrderStatus.SHIPPED, OrderStatus.DELIVERED),
        },
        {
            "status": "delivered",
            "title": "تحویل نهایی به خریدار",
            "description": "مرسوله با امضای تحویل‌گیرنده تحویل داده شد.",
            "timestamp": "۱۴۰۵/۰۷/۱۳ - ۱۱:۴۵",
            "location": f"{order.city}، مقصد",
            "completed": order.status == OrderStatus.DELIVERED,
        },
    ]

    items = []
    for it in order.items:
        items.append({
            "title": it.product_title,
            "size": it.size or "Free",
            "color": it.color,
            "quantity": it.quantity,
            "price": int(it.unit_price_rial // _TOMAN),
            "image": it.image or "",
        })

    status_str = "pending"
    if order.status == OrderStatus.PROCESSING:
        status_str = "processing"
    elif order.status == OrderStatus.SHIPPED:
        status_str = "handed_over"
    elif order.status == OrderStatus.DELIVERED:
        status_str = "delivered"
    elif order.status == OrderStatus.CANCELLED:
        status_str = "canceled"

    return TrackOrderResponse(
        orderNumber=order.order_number,
        createdAt=order.created_at.isoformat() if order.created_at else "",
        status=status_str,
        statusLabel=order.status_label or "در حال پردازش",
        recipientName=order.customer_name,
        recipientPhone=order.phone_number,
        shippingAddress=f"{order.province}، {order.city}، {order.postal_address}",
        trackingCode=order.tracking_code or "982341908234123456789012",
        carrier=order.shipping_provider or "شرکت ملی پست جمهوری اسلامی ایران (پست پیشتاز)",
        estimatedDelivery=order.estimated_delivery or "۲ تا ۴ روز کاری آینده",
        timeline=[TrackingEventSchema(**ev) for ev in timeline_items],
        items=items,
        totalAmount=int(order.total_amount_rial // _TOMAN),
        postalCode=order.postal_code,
        paymentMethod=order.payment_method,
        notes=order.notes,
    )


@router.post(
    "/create",
    response_model=OrderReceiptResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create Order (Nuxt Frontend Contract)",
)
async def create_order_frontend(
    payload: OrderCreateRequest,
    current_user: Optional[User] = Depends(get_optional_current_user),
    db: AsyncSession = Depends(get_db),
):
    if not payload.items or len(payload.items) == 0:
        raise DomainException(
            message="سبد خرید شما برای ثبت سفارش خالی است.",
            code="EMPTY_CART",
            status_code=400,
        )

    addr = payload.shippingAddress
    if not addr:
        raise DomainException(
            message="اطلاعات آدرس تحویل‌گیرنده الزامی است.",
            code="MISSING_ADDRESS",
            status_code=400,
        )

    # Find or create user
    user = current_user
    if not user:
        phone = addr.phoneNumber.strip()
        res = await db.execute(select(User).where(User.phone == phone))
        user = res.scalar_one_or_none()
        if not user:
            user = User(
                phone=phone,
                full_name=addr.fullName,
            )
            db.add(user)
            await db.commit()
            await db.refresh(user)

    order_num = f"KERAS-{str(uuid.uuid4().int)[:6]}"

    # 1. Resolve & lock variants server-side, compute authoritative prices, and deduct stock
    resolved_items = []
    subtotal_rial = 0

    for it in payload.items:
        variant = None
        if it.variantId and _is_valid_uuid(str(it.variantId)):
            v_res = await db.execute(
                select(ProductVariant)
                .where(ProductVariant.id == uuid.UUID(str(it.variantId)))
                .with_for_update()
            )
            variant = v_res.scalar_one_or_none()

        if not variant and it.slug:
            p_res = await db.execute(select(Product).where(Product.slug == it.slug))
            prod = p_res.scalar_one_or_none()
            if prod:
                v_stmt = select(ProductVariant).where(ProductVariant.product_id == prod.id)
                if it.color:
                    v_stmt = v_stmt.where(ProductVariant.color == it.color)
                if it.size:
                    v_stmt = v_stmt.where(ProductVariant.size == it.size)
                v_res = await db.execute(v_stmt.with_for_update().limit(1))
                variant = v_res.scalar_one_or_none()

        if not variant:
            raise DomainException(
                message=f"تنوع انتخاب‌شده برای محصول «{it.title}» یافت نشد.",
                code="VARIANT_NOT_FOUND",
                status_code=400,
            )

        p_res = await db.execute(select(Product).where(Product.id == variant.product_id))
        product = p_res.scalar_one_or_none()
        if not product or not product.is_active:
            raise DomainException(
                message=f"محصول «{it.title}» در حال حاضر فعال نیست.",
                code="PRODUCT_UNAVAILABLE",
                status_code=400,
            )

        if variant.stock < it.quantity:
            raise DomainException(
                message=f"موجودی انبار برای «{product.title}» ({variant.color} / {variant.size}) کافی نیست.",
                code="INSUFFICIENT_STOCK",
                status_code=400,
            )

        variant.stock -= it.quantity
        unit_price_rial = (
            variant.price_rial
            if (variant.price_rial is not None and variant.price_rial > 0)
            else product.base_price_rial
        )
        line_total_rial = unit_price_rial * it.quantity
        subtotal_rial += line_total_rial
        resolved_items.append((it, product, variant, unit_price_rial, line_total_rial))

    # 2. Validate coupon server-side (never trust client-supplied couponDiscount)
    discount_rial = 0
    if payload.couponCode:
        from app.schemas.coupon import CouponValidateRequest
        c_req = CouponValidateRequest(code=payload.couponCode, cart_subtotal_rial=subtotal_rial)
        coupon_obj, discount_rial = await coupon_service.validate_and_calculate(db=db, request_data=c_req)
        coupon_obj.times_used += 1

    # 3. Compute shipping fee server-side from SiteSetting
    shipping_method = (payload.shippingMethod or "standard").lower()
    ship_res = await db.execute(select(SiteSetting).where(SiteSetting.key == "shipping"))
    ship_setting = ship_res.scalar_one_or_none()
    ship_cfg = ship_setting.value if ship_setting and isinstance(ship_setting.value, dict) else {}

    free_threshold_toman = int(ship_cfg.get("freeShippingThreshold", 1500000))
    standard_cost_toman = int(ship_cfg.get("standardCost", 65000))
    express_cost_toman = int(ship_cfg.get("expressCost", 120000))

    if shipping_method == "express":
        shipping_cost_rial = express_cost_toman * _TOMAN
    elif subtotal_rial >= (free_threshold_toman * _TOMAN):
        shipping_cost_rial = 0
    else:
        shipping_cost_rial = standard_cost_toman * _TOMAN

    final_total_rial = max(0, subtotal_rial - discount_rial + shipping_cost_rial)

    order = Order(
        order_number=order_num,
        user_id=user.id,
        customer_name=addr.fullName,
        phone_number=addr.phoneNumber,
        province=addr.province,
        city=addr.city,
        postal_address=addr.exactAddress,
        postal_code=addr.postalCode,
        building_number=addr.buildingNumber,
        unit=addr.unit,
        notes=addr.notes,
        subtotal_amount_rial=subtotal_rial,
        discount_amount_rial=discount_rial,
        shipping_cost_rial=shipping_cost_rial,
        total_amount_rial=final_total_rial,
        status=OrderStatus.PENDING,
        status_label="در انتظار پرداخت",
        shipping_method=shipping_method,
        payment_method=payload.paymentMethod or "online_gateway",
        tracking_code=f"TRK-{str(uuid.uuid4().int)[:12]}",
    )
    db.add(order)
    await db.flush()

    for it, product, variant, unit_price_rial, line_total_rial in resolved_items:
        order_item = OrderItem(
            order_id=order.id,
            product_id=product.numeric_id,
            variant_id=variant.id,
            product_slug=product.slug,
            product_title=product.title,
            variant_title=f"{variant.color or ''} / {variant.size or ''}".strip(" /"),
            size=variant.size,
            color=variant.color,
            image=it.image,
            quantity=it.quantity,
            unit_price_rial=unit_price_rial,
            total_price_rial=line_total_rial,
            cost_price_rial=variant.cost_price_rial,
        )
        db.add(order_item)
        db.add(
            InventoryMovement(
                variant_id=variant.id,
                delta=-it.quantity,
                reason="online_sale",
                order_id=order.id,
                actor_user_id=user.id,
            )
        )

    await db.commit()
    res = await db.execute(select(Order).where(Order.id == order.id).options(selectinload(Order.items)))
    created_order = res.scalar_one()

    return _build_receipt_response(created_order)


@router.post(
    "/track",
    response_model=TrackOrderResponse,
    status_code=status.HTTP_200_OK,
    summary="Track Order by Number or Tracking Code",
)
async def track_order(
    payload: TrackOrderRequest,
    db: AsyncSession = Depends(get_db),
):
    query = payload.get_query()
    if not query:
        raise DomainException(
            message="لطفاً شماره سفارش یا شماره تلفن همراه را وارد نمایید.",
            code="INVALID_QUERY",
            status_code=422,
        )

    stmt = (
        select(Order)
        .where(
            or_(
                Order.order_number == query,
                Order.tracking_code == query,
                Order.phone_number == query,
            )
        )
        .options(selectinload(Order.items))
        .order_by(Order.created_at.desc())
        .limit(1)
    )
    res = await db.execute(stmt)
    order = res.scalar_one_or_none()

    if not order:
        raise DomainException(
            message="سفارشی با این مشخصات یافت نشد.",
            code="ORDER_NOT_FOUND",
            status_code=404,
        )

    resp = _build_tracking_response(order)
    # Mask sensitive PII on unauthenticated public tracking endpoint
    if resp.shippingAddress:
        resp.shippingAddress = "محرمانه (جهت امنیت مشتری مخفی شده است)"
    if resp.postalCode:
        resp.postalCode = "**********"
    if resp.recipientPhone and len(resp.recipientPhone) >= 7:
        p = resp.recipientPhone
        resp.recipientPhone = f"{p[:4]}***{p[-4:]}"
    return resp


@router.get("", response_model=PaginatedOrdersResponse, summary="List orders with server pagination, filters, and tab counts")
@router.get("/", response_model=PaginatedOrdersResponse, include_in_schema=False)
async def list_orders_desk(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=10, ge=1, le=100),
    status: Optional[str] = Query(default=None),
    carrier: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    db: AsyncSession = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    # 1. Compute aggregate tab counts across ALL orders
    all_res = await db.execute(select(func.count(Order.id)))
    total_all = all_res.scalar() or 0

    processing_res = await db.execute(
        select(func.count(Order.id)).where(
            Order.status.in_([OrderStatus.PENDING, OrderStatus.PROCESSING])
        )
    )
    total_processing = processing_res.scalar() or 0

    shipped_res = await db.execute(
        select(func.count(Order.id)).where(Order.status == OrderStatus.SHIPPED)
    )
    total_shipped = shipped_res.scalar() or 0

    delivered_res = await db.execute(
        select(func.count(Order.id)).where(Order.status == OrderStatus.DELIVERED)
    )
    total_delivered = delivered_res.scalar() or 0

    archived_res = await db.execute(
        select(func.count(Order.id)).where(Order.status == OrderStatus.CANCELLED)
    )
    total_archived = archived_res.scalar() or 0

    counts = OrderStatusCounts(
        all=total_all,
        processing=total_processing,
        shipped=total_shipped,
        delivered=total_delivered,
        archived=total_archived,
    )

    # 2. Build filtered query
    stmt = select(Order).options(selectinload(Order.items))
    count_stmt = select(func.count(Order.id))

    if status and status != "all":
        st_lower = status.lower()
        if st_lower == "processing":
            stmt = stmt.where(Order.status.in_([OrderStatus.PENDING, OrderStatus.PROCESSING]))
            count_stmt = count_stmt.where(Order.status.in_([OrderStatus.PENDING, OrderStatus.PROCESSING]))
        elif st_lower in ("shipped", "handed_over"):
            stmt = stmt.where(Order.status == OrderStatus.SHIPPED)
            count_stmt = count_stmt.where(Order.status == OrderStatus.SHIPPED)
        elif st_lower == "delivered":
            stmt = stmt.where(Order.status == OrderStatus.DELIVERED)
            count_stmt = count_stmt.where(Order.status == OrderStatus.DELIVERED)
        elif st_lower in ("archived", "canceled", "cancelled", "returned"):
            stmt = stmt.where(Order.status == OrderStatus.CANCELLED)
            count_stmt = count_stmt.where(Order.status == OrderStatus.CANCELLED)
        elif st_lower == "pending":
            stmt = stmt.where(Order.status == OrderStatus.PENDING)
            count_stmt = count_stmt.where(Order.status == OrderStatus.PENDING)

    if carrier and carrier != "all":
        c_lower = carrier.lower()
        if c_lower == "post":
            carrier_filter = or_(
                Order.shipping_provider.ilike("%پست%"),
                Order.shipping_provider.ilike("%post%"),
                Order.shipping_method.ilike("%standard%"),
            )
            stmt = stmt.where(carrier_filter)
            count_stmt = count_stmt.where(carrier_filter)
        elif c_lower == "tipax":
            carrier_filter = or_(
                Order.shipping_provider.ilike("%تیپاکس%"),
                Order.shipping_provider.ilike("%tipax%"),
            )
            stmt = stmt.where(carrier_filter)
            count_stmt = count_stmt.where(carrier_filter)
        elif c_lower == "courier":
            carrier_filter = or_(
                Order.shipping_provider.ilike("%پیک%"),
                Order.shipping_provider.ilike("%courier%"),
            )
            stmt = stmt.where(carrier_filter)
            count_stmt = count_stmt.where(carrier_filter)

    if search and search.strip():
        term = f"%{search.strip()}%"
        search_filter = or_(
            Order.order_number.ilike(term),
            Order.customer_name.ilike(term),
            Order.phone_number.ilike(term),
            Order.tracking_code.ilike(term),
        )
        stmt = stmt.where(search_filter)
        count_stmt = count_stmt.where(search_filter)

    filtered_res = await db.execute(count_stmt)
    total_filtered = filtered_res.scalar() or 0

    offset = (page - 1) * limit
    stmt = stmt.order_by(Order.created_at.desc()).offset(offset).limit(limit)

    orders_res = await db.execute(stmt)
    orders = orders_res.scalars().unique().all()

    total_pages = math.ceil(total_filtered / limit) if total_filtered > 0 else 1

    return PaginatedOrdersResponse(
        items=[_build_tracking_response(o) for o in orders],
        total=total_filtered,
        page=page,
        limit=limit,
        total_pages=total_pages,
        counts=counts,
    )


@router.patch("/{order_number}/status", response_model=TrackOrderResponse)
async def update_order_status_desk(
    order_number: str,
    payload: OrderDeskStatusUpdateRequest,
    db: AsyncSession = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    stmt = (
        select(Order)
        .where(_order_lookup_filter(order_number))
        .options(selectinload(Order.items))
    )
    res = await db.execute(stmt)
    order = res.scalar_one_or_none()
    if not order:
        raise DomainException(
            message=f"Order '{order_number}' not found.",
            code="ORDER_NOT_FOUND",
            status_code=404,
        )

    st_map = {
        "pending": OrderStatus.PENDING,
        "processing": OrderStatus.PROCESSING,
        "shipped": OrderStatus.SHIPPED,
        "handed_over": OrderStatus.SHIPPED,
        "delivered": OrderStatus.DELIVERED,
        "canceled": OrderStatus.CANCELLED,
        "cancelled": OrderStatus.CANCELLED,
        "returned": OrderStatus.CANCELLED,
    }
    old_status = order.status
    new_enum = st_map.get(payload.status.lower(), OrderStatus.PENDING)
    order.status = new_enum

    # Restore variant stock when transitioning into CANCELLED/RETURNED
    if old_status != OrderStatus.CANCELLED and new_enum == OrderStatus.CANCELLED:
        for item in order.items:
            if item.variant_id:
                v_res = await db.execute(
                    select(ProductVariant)
                    .where(ProductVariant.id == item.variant_id)
                    .with_for_update()
                )
                variant = v_res.scalar_one_or_none()
                if variant:
                    variant.stock += item.quantity
                    db.add(
                        InventoryMovement(
                            variant_id=variant.id,
                            delta=item.quantity,
                            reason="return",
                            order_id=order.id,
                            actor_user_id=admin_user.id,
                        )
                    )

    label_map = {
        OrderStatus.PENDING: "در انتظار بررسی",
        OrderStatus.PROCESSING: "در حال بسته‌بندی",
        OrderStatus.SHIPPED: "تحویل به پست / تیپاکس",
        OrderStatus.DELIVERED: "تحویل نهایی به مشتری",
        OrderStatus.CANCELLED: "لغو شده / انصراف",
    }
    order.status_label = label_map.get(new_enum, payload.status)

    now_str = datetime.now(timezone.utc).strftime("%Y/%m/%d - %H:%M")
    if not order.timeline:
        order.timeline = []

    order.timeline.append({
        "status": payload.status,
        "title": f"تغییر وضعیت به {order.status_label}",
        "description": payload.customNote or f"وضعیت سفارش توسط مدیر عملیات به {order.status_label} تغییر یافت.",
        "timestamp": now_str,
        "location": "مرکز عملیات آتلیه کراس",
        "completed": True,
    })
    flag_modified(order, "timeline")

    await db.commit()
    res = await db.execute(stmt)
    return _build_tracking_response(res.scalar_one())


@router.patch("/{order_number}/tracking", response_model=TrackOrderResponse)
async def update_order_tracking_desk(
    order_number: str,
    payload: OrderDeskTrackingUpdateRequest,
    db: AsyncSession = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    stmt = (
        select(Order)
        .where(_order_lookup_filter(order_number))
        .options(selectinload(Order.items))
    )
    res = await db.execute(stmt)
    order = res.scalar_one_or_none()
    if not order:
        raise DomainException(
            message=f"Order '{order_number}' not found.",
            code="ORDER_NOT_FOUND",
            status_code=404,
        )

    order.tracking_code = payload.trackingCode.strip()
    if payload.carrier:
        order.shipping_provider = payload.carrier
    if order.status in (OrderStatus.PENDING, OrderStatus.PROCESSING):
        order.status = OrderStatus.SHIPPED
        order.status_label = "تحویل به پست / تیپاکس"

    now_str = datetime.now(timezone.utc).strftime("%Y/%m/%d - %H:%M")
    if not order.timeline:
        order.timeline = []

    order.timeline.append({
        "status": "shipped",
        "title": "صدور بارکد و تحویل مرسوله",
        "description": f"کد رهگیری {order.tracking_code} ثبت و مرسوله به شرکت حمل تحویل داده شد.",
        "timestamp": now_str,
        "location": "مرکز عملیات آتلیه کراس",
        "completed": True,
    })
    flag_modified(order, "timeline")

    await db.commit()
    res = await db.execute(stmt)
    return _build_tracking_response(res.scalar_one())


@router.post("/manual", response_model=TrackOrderResponse, status_code=status.HTTP_201_CREATED)
async def create_manual_order_desk(
    payload: ManualOrderCreateRequest,
    db: AsyncSession = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    res_user = await db.execute(select(User).where(User.phone == payload.recipientPhone))
    user = res_user.scalar_one_or_none()
    if not user:
        user = User(
            phone=payload.recipientPhone,
            full_name=payload.recipientName,
        )
        db.add(user)
        await db.commit()
        await db.refresh(user)

    num = str(uuid.uuid4().int)[:6]
    order_num = f"KRS-{num}"

    total_toman = payload.totalAmount
    order = Order(
        order_number=order_num,
        user_id=user.id,
        customer_name=payload.recipientName,
        phone_number=payload.recipientPhone,
        province="تهران",
        city="تهران",
        postal_address=payload.shippingAddress,
        postal_code=payload.postalCode or "1965943211",
        subtotal_amount_rial=total_toman * _TOMAN,
        discount_amount_rial=0,
        shipping_cost_rial=0,
        total_amount_rial=total_toman * _TOMAN,
        status=OrderStatus.PENDING,
        status_label="در انتظار بررسی",
        shipping_method="standard",
        payment_method="کارت به کارت / فیش بانکی",
        tracking_code="",
        shipping_provider="شرکت ملی پست (پیشتاز)",
        estimated_delivery="۲ الی ۳ روز کاری",
        timeline=[
            {
                "status": "pending",
                "title": "ثبت سفارش دستی",
                "description": "سفارش دستی توسط مدیر سیستم در پنل ثبت گردید.",
                "timestamp": datetime.now(timezone.utc).strftime("%Y/%m/%d - %H:%M"),
                "location": "مرکز عملیات آتلیه کراس",
                "completed": True,
            }
        ],
    )
    db.add(order)
    await db.flush()

    if not payload.items:
        raise DomainException(
            message="حداقل یک کالا باید برای ثبت سفارش دستی انتخاب شود.",
            code="EMPTY_ITEMS",
            status_code=400,
        )

    for it in payload.items:
        qty = int(it.get("quantity") or 1)
        unit_price_toman = int(it.get("price") or 0)
        v_id = it.get("variantId") or it.get("variant_id")
        cost_rial = None
        if v_id and _is_valid_uuid(str(v_id)):
            v_res = await db.execute(
                select(ProductVariant)
                .where(ProductVariant.id == uuid.UUID(str(v_id)))
                .with_for_update()
            )
            variant = v_res.scalar_one_or_none()
            if variant:
                if variant.stock < qty:
                    raise DomainException(
                        message=f"موجودی انبار برای «{it.get('title', 'محصول')}» کافی نیست.",
                        code="INSUFFICIENT_STOCK",
                        status_code=400,
                    )
                variant.stock -= qty
                cost_rial = variant.cost_price_rial
                db.add(
                    InventoryMovement(
                        variant_id=variant.id,
                        delta=-qty,
                        reason="offline_sale",
                        order_id=order.id,
                        actor_user_id=admin_user.id,
                    )
                )

        order_item = OrderItem(
            order_id=order.id,
            product_id=it.get("productId") if isinstance(it.get("productId"), int) else None,
            variant_id=uuid.UUID(str(v_id)) if (v_id and _is_valid_uuid(str(v_id))) else None,
            product_slug=it.get("slug"),
            product_title=it.get("title") or "محصول سفارش دستی",
            variant_title=f"{it.get('color') or ''} / {it.get('size') or ''}".strip(" /") or "استاندارد",
            size=it.get("size"),
            color=it.get("color"),
            image=it.get("image") or "",
            quantity=qty,
            unit_price_rial=unit_price_toman * _TOMAN,
            total_price_rial=unit_price_toman * qty * _TOMAN,
            cost_price_rial=cost_rial,
        )
        db.add(order_item)

    await db.commit()
    res = await db.execute(select(Order).where(Order.id == order.id).options(selectinload(Order.items)))
    return _build_tracking_response(res.scalar_one())


@router.get(
    "/{order_identifier}",
    response_model=Union[OrderReceiptResponse, OrderResponse],
    status_code=status.HTTP_200_OK,
    summary="Get Order By Number or ID",
)
async def get_order_by_identifier(
    order_identifier: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    stmt = (
        select(Order)
        .where(_order_lookup_filter(order_identifier))
        .options(selectinload(Order.items))
    )
    res = await db.execute(stmt)
    order = res.scalar_one_or_none()

    if not order:
        raise DomainException(
            message="سفارش یافت نشد.",
            code="ORDER_NOT_FOUND",
            status_code=404,
        )

    if current_user.role != UserRole.ADMIN and order.user_id != current_user.id:
        raise DomainException(
            message="شما اجازه دسترسی به این سفارش را ندارید.",
            code="FORBIDDEN",
            status_code=403,
        )

    # Return receipt format if queried by order_number (e.g. KERAS-...)
    if order.order_number == order_identifier:
        return _build_receipt_response(order)

    return OrderResponse.model_validate(order)


@router.post(
    "/checkout",
    response_model=PaymentInitResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Legacy Create Order & Initialize Payment Gateway",
)
async def create_checkout(
    payload: OrderCreateRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    frontend_url = settings.FRONTEND_URL.rstrip("/")
    callback_url = f"{frontend_url}/payment/callback"

    result = await order_service.create_order_and_checkout(
        db=db,
        user=current_user,
        request_data=payload,
        base_callback_url=callback_url,
    )

    return PaymentInitResponse(**result)


@router.post(
    "/{order_id}/cancel",
    response_model=OrderResponse,
    status_code=status.HTTP_200_OK,
    summary="Cancel Unpaid Pending Order",
)
async def cancel_pending_order(
    order_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if not _is_valid_uuid(order_id):
        raise DomainException(
            message="Order not found.", code="ORDER_NOT_FOUND", status_code=404
        )
    order = await order_service.cancel_pending_order_by_user(
        db=db, user=current_user, order_id=order_id
    )
    return OrderResponse.model_validate(order)